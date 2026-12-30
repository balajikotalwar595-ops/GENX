import crypto from "node:crypto";
import { getPrisma } from "@/backend/database/prisma";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import {
  formatMaskedTalukaLocation,
  resolveTalukaCentroid,
  stripSensitiveEvidenceMetadata,
} from "@/backend/security/sensitiveMasking";
import {
  generateCandidateComplaintId,
  type ComplaintIdLocationInput,
} from "@/backend/services/complaintId";
import {
  evaluateActivePolicy,
  persistPolicyStateInTx,
  runComplaintIntelligencePipeline,
  type ComplaintIntelligenceOutput,
} from "@/backend/services/complaintIntelligenceService";
import { evaluateEmergencyOnly } from "@/backend/services/intakePolicyGate";
import { emitCitizenAndOutboxNotifications } from "@/backend/services/notificationOutboxService";
import type { CreateComplaintPayload } from "@/backend/validators/complaint";
import type { Prisma } from "@/generated/prisma/client";
import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  ComplaintStatus,
  EvidenceMetadata,
  TimelineEntry,
} from "@/types/dashboard";

const CATEGORY_DEPARTMENTS: Record<ComplaintCategory, string> = {
  "Roads & Infrastructure": "Public Works Department",
  "Water Supply": "Municipal Water & Sewerage Board",
  Sanitation: "Solid Waste & Sanitation Department",
  Electricity: "Civic Streetlight & Electrical Division",
  "Public Safety": "Municipal Traffic & Public Safety Cell",
  "Parks & Environment": "Parks & Horticulture Wing",
};

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toTimeLabel(date: Date): string {
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

async function generateUniqueComplaintId(
  locationInput: ComplaintIdLocationInput,
): Promise<string> {
  const prisma = getPrisma();

  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = generateCandidateComplaintId(locationInput, 4);
    const exists = await prisma.complaint.findFirst({
      where: {
        OR: [{ id: candidate }, { ticketCode: candidate }],
      },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  // Fallback keeps non-sequential mixed alphanumeric anonymity even on extreme collision.
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = generateCandidateComplaintId(locationInput, 6);
    const exists = await prisma.complaint.findFirst({
      where: {
        OR: [{ id: candidate }, { ticketCode: candidate }],
      },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return generateCandidateComplaintId(locationInput, 8);
}

type PrismaComplaintWithRelations = Awaited<ReturnType<typeof fetchOneRaw>>;

async function fetchOneRaw(idOrTicket: string) {
  const prisma = getPrisma();
  const cleaned = idOrTicket.trim();
  return prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: cleaned, mode: "insensitive" } },
        { ticketCode: { equals: cleaned, mode: "insensitive" } },
      ],
    },
    include: {
      evidence: { orderBy: { createdAt: "asc" } },
      timeline: { orderBy: { stepOrder: "asc" } },
      policyState: {
        select: { sensitive: true, identityHiding: true, taluka: true },
      },
    },
  });
}

const EVIDENCE_SUMMARY_SELECT = {
  id: true,
  fileName: true,
  kind: true,
  sizeLabel: true,
  note: true,
  mimeType: true,
  metadataJson: true,
} as const;

type ComplaintRowShape = Omit<NonNullable<PrismaComplaintWithRelations>, "evidence"> & {
  evidence: Array<{
    id: string;
    fileName: string;
    kind: string;
    sizeLabel: string;
    note: string;
    mimeType: string | null;
    previewDataUrl?: string | null;
    metadataJson: Prisma.JsonValue | null;
  }>;
};

function encodeComplaintCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: id }), "utf8").toString(
    "base64url",
  );
}

function decodeComplaintCursor(raw?: string | null): { createdAt: Date; id: string } | null {
  if (!raw || typeof raw !== "string" || raw.length > 256) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      c?: unknown;
      i?: unknown;
    };
    if (typeof parsed.c !== "string" || typeof parsed.i !== "string" || !parsed.i.trim()) {
      return null;
    }
    const dt = new Date(parsed.c);
    if (!Number.isFinite(dt.getTime())) return null;
    return { createdAt: dt, id: parsed.i.trim() };
  } catch {
    return null;
  }
}

function mapComplaintToDetail(
  row: ComplaintRowShape,
  options?: { maskSensitiveForNonOwner?: boolean },
): ComplaintDetail {
  const isProtected =
    Boolean(options?.maskSensitiveForNonOwner) &&
    Boolean(row.policyState?.sensitive || row.policyState?.identityHiding);
  const maskedLoc = isProtected
    ? formatMaskedTalukaLocation(row.policyState?.taluka)
    : null;
  const coords = isProtected
    ? resolveTalukaCentroid(row.policyState?.taluka)
    : { lat: row.lat, lng: row.lng };

  return {
    id: row.id,
    ticketCode: row.ticketCode,
    title: isProtected ? redactPiiForLlm(row.title) : row.title,
    description: isProtected ? redactPiiForLlm(row.description) : row.description,
    category: row.category as ComplaintCategory,
    priority: row.priority as ComplaintPriority,
    status: row.status as ComplaintStatus,
    ward: maskedLoc ? maskedLoc.ward : row.ward,
    location: maskedLoc ? maskedLoc.location : row.location,
    landmark: maskedLoc ? undefined : (row.landmark ?? undefined),
    department: row.department,
    submittedOn: toIsoDate(row.createdAt),
    updatedOn: toIsoDate(row.updatedAt),
    submittedAt: toTimeLabel(row.createdAt),
    submittedByName: row.submittedByName ?? undefined,
    submittedByEmail: row.submittedByEmail ?? undefined,
    relatedIds: [],
    verificationNote: row.verificationNote,
    coordinates: coords,
    evidence: row.evidence.map((ev) => {
      const rawMeta = (ev.metadataJson as EvidenceMetadata | null) ?? undefined;
      return {
        id: ev.id,
        fileName: ev.fileName,
        kind: ev.kind === "Document" ? "Document" : "Photo",
        sizeLabel: ev.sizeLabel,
        note: ev.note,
        mimeType: ev.mimeType ?? undefined,
        previewDataUrl: ev.previewDataUrl ?? undefined,
        metadata: isProtected ? stripSensitiveEvidenceMetadata(rawMeta) : rawMeta,
      };
    }),
    timeline: row.timeline.map((step) => ({
      id: step.id,
      step: step.step as TimelineEntry["step"],
      label: step.label,
      description: isProtected ? redactPiiForLlm(step.description) : step.description,
      date: step.date ?? undefined,
      state: step.state as TimelineEntry["state"],
    })),
  };
}

export function stripSubmitterPiiForNonOwner(
  complaint: ComplaintDetail,
  isStrictOwner: boolean,
): ComplaintDetail {
  if (isStrictOwner) return complaint;
  return {
    ...complaint,
    submittedByName: undefined,
    submittedByEmail: undefined,
  };
}

export async function getComplaintOwnership(idOrTicket: string): Promise<{
  id: string;
  submittedByUid: string | null;
  submittedByEmail: string | null;
} | null> {
  const prisma = getPrisma();
  const cleaned = idOrTicket.trim();
  if (!cleaned) return null;

  return prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: cleaned, mode: "insensitive" } },
        { ticketCode: { equals: cleaned, mode: "insensitive" } },
      ],
    },
    select: { id: true, submittedByUid: true, submittedByEmail: true },
  });
}

export async function listComplaintsPageFromDb(
  filter?: {
    uid?: string;
    email?: string;
  },
  options?: {
    maskSensitiveForNonOwner?: boolean;
    cursor?: string | null;
    limit?: number;
  },
): Promise<{ complaints: ComplaintDetail[]; nextCursor: string | null }> {
  const prisma = getPrisma();
  const limit = Math.max(1, Math.min(100, options?.limit ?? 50));
  const decodedCursor = decodeComplaintCursor(options?.cursor);

  const ownerClauses: Array<Prisma.ComplaintWhereInput> = [];
  if (filter?.uid?.trim()) {
    ownerClauses.push({ submittedByUid: filter.uid.trim() });
  }
  if (filter?.email?.trim()) {
    ownerClauses.push({
      submittedByEmail: { equals: filter.email.trim(), mode: "insensitive" },
    });
  }

  const andClauses: Prisma.ComplaintWhereInput[] = [];
  if (ownerClauses.length === 1) andClauses.push(ownerClauses[0]);
  else if (ownerClauses.length > 1) andClauses.push({ OR: ownerClauses });

  if (decodedCursor) {
    andClauses.push({
      OR: [
        { createdAt: { lt: decodedCursor.createdAt } },
        {
          AND: [
            { createdAt: decodedCursor.createdAt },
            { id: { lt: decodedCursor.id } },
          ],
        },
      ],
    });
  }

  const where: Prisma.ComplaintWhereInput | undefined =
    andClauses.length === 0 ? undefined : andClauses.length === 1 ? andClauses[0] : { AND: andClauses };

  const rows = await prisma.complaint.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: {
      // Omit previewDataUrl from list queries to keep responses fast and lightweight.
      evidence: {
        orderBy: { createdAt: "asc" },
        select: EVIDENCE_SUMMARY_SELECT,
      },
      timeline: { orderBy: { stepOrder: "asc" } },
      policyState: {
        select: { sensitive: true, identityHiding: true, taluka: true },
      },
    },
  });

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows[pageRows.length - 1];
  return {
    complaints: pageRows.map((r) => mapComplaintToDetail(r, options)),
    nextCursor: hasMore && last ? encodeComplaintCursor(last.createdAt, last.id) : null,
  };
}

export async function listComplaintsFromDb(
  filter?: {
    uid?: string;
    email?: string;
  },
  options?: { maskSensitiveForNonOwner?: boolean },
): Promise<ComplaintDetail[]> {
  const page = await listComplaintsPageFromDb(filter, { ...options, limit: 100 });
  return page.complaints;
}

export async function findComplaintInDb(
  idOrTicket: string,
  options?: { maskSensitiveForNonOwner?: boolean },
): Promise<ComplaintDetail | null> {
  const cleaned = idOrTicket.trim();
  if (!cleaned) return null;

  const exact = await fetchOneRaw(cleaned);
  return exact ? mapComplaintToDetail(exact, options) : null;
}

export interface CreatedComplaintWithIntelligence {
  complaint: ComplaintDetail;
  policyState: ComplaintIntelligenceOutput["policyState"];
  similarCases: ComplaintIntelligenceOutput["similarCases"];
  duplicateSuggestions: ComplaintIntelligenceOutput["duplicateSuggestions"];
  aiStatus: ComplaintIntelligenceOutput["aiStatus"];
  auditActions: string[];
}

export async function createComplaintWithIntelligenceInDb(
  payload: CreateComplaintPayload & { submittedByEmailVerified?: boolean },
): Promise<CreatedComplaintWithIntelligence> {
  const prisma = getPrisma();
  const category = payload.category as ComplaintCategory;
  const fallbackDepartment = CATEGORY_DEPARTMENTS[category];
  const submittedAt = new Date();
  const policy = await evaluateActivePolicy({
    categoryId: payload.categoryId || undefined,
    title: payload.title,
    description: payload.description,
    ward: payload.ward,
    location: payload.location,
    landmark: payload.landmark || undefined,
    fallbackCategory: category,
    fallbackDepartment,
    taluka: payload.taluka || undefined,
    answersJson: payload.answersJson,
    submittedAt,
  });

  const precheck = evaluateEmergencyOnly([payload.title, payload.description], "en");
  const isProtectedOnIngest = Boolean(
    policy.sensitive || policy.identityHiding || precheck.needsHumanReview,
  );
  if (isProtectedOnIngest) {
    policy.needsHumanReview = true;
  }

  const department = policy.departmentName || fallbackDepartment;
  const today = toIsoDate(submittedAt);
  const locationIdInput: ComplaintIdLocationInput = {
    taluka: policy.taluka !== "UNSPECIFIED" ? policy.taluka : payload.taluka || undefined,
    ward: payload.ward,
    location: payload.location,
    landmark: payload.landmark || undefined,
    year: submittedAt.getFullYear(),
  };

  const isUniqueCollision = (err: unknown): boolean =>
    Boolean(
      err &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code?: unknown }).code === "P2002",
    );

  // Atomically create Complaint + ComplaintPolicyState + ComplaintPolicyDecision in one transaction
  // with P2002 collision retries so partial records can never persist.
  let created: NonNullable<PrismaComplaintWithRelations> | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = await generateUniqueComplaintId(locationIdInput);
    // Store ONE unified canonical ID as both `id` (Complaint ID) and `ticketCode` (Ticket/Tracking ID).
    const ticketCode = id;
    try {
      created = await prisma.$transaction(async (tx) => {
        const row = await tx.complaint.create({
          data: {
            id,
            ticketCode,
            title: payload.title,
            description: payload.description,
            category,
            priority: payload.priority,
            status: "Pending",
            ward: payload.ward,
            location: payload.location,
            landmark: payload.landmark || null,
            department,
            lat: payload.coordinates.lat,
            lng: payload.coordinates.lng,
            submittedByUid: payload.submittedByUid || null,
            submittedByName: payload.submittedByName || null,
            submittedByEmail: payload.submittedByEmail || null,
            verificationNote:
              "Submitted by citizen. Resolution verification will open once the assigned department completes field action.",
            createdAt: submittedAt,
            evidence: {
              create: payload.evidence.map((ev) => {
                const sanitizedMeta = isProtectedOnIngest
                  ? stripSensitiveEvidenceMetadata(ev.metadata)
                  : ev.metadata;
                return {
                  fileName: ev.fileName,
                  kind: ev.kind,
                  sizeLabel: ev.sizeLabel,
                  note: ev.note,
                  mimeType: ev.mimeType ?? sanitizedMeta?.mimeType ?? null,
                  previewDataUrl: ev.previewDataUrl ?? null,
                  metadataJson: sanitizedMeta
                    ? (sanitizedMeta as unknown as Prisma.InputJsonValue)
                    : undefined,
                };
              }),
            },
            timeline: {
              create: [
                {
                  stepOrder: 1,
                  step: "Submitted",
                  label: "Complaint Submitted",
                  description: `Registered under ${payload.ward} with ID ${id}.`,
                  date: today,
                  state: "completed",
                },
                {
                  stepOrder: 2,
                  step: "Under Review",
                  label: "Initial Triage & Routing",
                  description: policy.needsHumanReview
                    ? `Queued for human review (${department}).`
                    : `Queued for review and routing to ${department}.`,
                  date: today,
                  state: "current",
                },
                {
                  stepOrder: 3,
                  step: "Related Check",
                  label: "Nearby Incident Grouping",
                  description: "System checks for related citizen reports in the same ward.",
                  state: "upcoming",
                },
                {
                  stepOrder: 4,
                  step: "Department Action",
                  label: "Field Inspection & Resolution",
                  description: `${department} inspects the site and records corrective action.`,
                  state: "upcoming",
                },
                {
                  stepOrder: 5,
                  step: "Verification",
                  label: "Citizen Confirmation",
                  description: "You will be asked to confirm whether the issue is resolved.",
                  state: "upcoming",
                },
              ],
            },
          },
          include: {
            evidence: { orderBy: { createdAt: "asc" } },
            timeline: { orderBy: { stepOrder: "asc" } },
            policyState: {
              select: { sensitive: true, identityHiding: true, taluka: true },
            },
          },
        });

        await persistPolicyStateInTx(tx, {
          complaintId: row.id,
          submittedAt,
          policy,
          answersJson: payload.answersJson,
        });

        return row;
      });
      break;
    } catch (err) {
      if (isUniqueCollision(err) && attempt < 4) continue;
      throw err;
    }
  }

  if (!created) {
    throw new Error("Failed to create complaint after unique ID collision retries.");
  }

  const intelligence = await runComplaintIntelligencePipeline({
    complaintId: created.id,
    title: created.title,
    description: created.description,
    category: created.category,
    ward: created.ward,
    location: created.location,
    landmark: created.landmark,
    submittedAt,
    policy,
    answersJson: payload.answersJson,
    policyAlreadyPersisted: true,
  });

  await emitCitizenAndOutboxNotifications({
    complaintId: created.id,
    recipientUid: created.submittedByUid,
    recipientEmail: created.submittedByEmail,
    recipientEmailVerified: payload.submittedByEmailVerified,
    type: "SUBMITTED",
    title: `Complaint Registered (${created.id})`,
    message: `Your report "${created.title}" has been registered under ${created.ward} and queued for ${department}.`,
    department,
    status: created.status,
    sensitive: Boolean(policy.sensitive || policy.identityHiding),
    traceId: intelligence.aiStatus.traceId,
  });

  const detail = mapComplaintToDetail(created);
  // Citizen responses must NEVER expose other citizens' complaint IDs, titles, or relatedIds.
  detail.relatedIds = [];

  return {
    complaint: detail,
    policyState: intelligence.policyState,
    similarCases: intelligence.similarCases,
    duplicateSuggestions: intelligence.duplicateSuggestions,
    aiStatus: intelligence.aiStatus,
    auditActions: intelligence.auditActions,
  };
}

export async function createComplaintInDb(
  payload: CreateComplaintPayload,
): Promise<ComplaintDetail> {
  const result = await createComplaintWithIntelligenceInDb(payload);
  return result.complaint;
}

export interface DeleteOrWithdrawComplaintResult {
  deleted: boolean;
  withdrawn?: boolean;
  status?: ComplaintStatus;
  id?: string;
  ticketCode?: string;
  title?: string;
}

export async function deleteComplaintFromDb(
  idOrTicket: string,
): Promise<DeleteOrWithdrawComplaintResult> {
  const prisma = getPrisma();
  const cleaned = idOrTicket.trim();
  if (!cleaned) return { deleted: false };

  const existing = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: cleaned, mode: "insensitive" } },
        { ticketCode: { equals: cleaned, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      ticketCode: true,
      title: true,
      status: true,
      workflowStatus: true,
      withdrawnAt: true,
      incidentLinks: { select: { incidentId: true }, take: 1 },
      _count: {
        select: {
          duplicateSources: { where: { status: "CONFIRMED" } },
          duplicateTargets: { where: { status: "CONFIRMED" } },
          aiAuditLogs: true,
        },
      },
    },
  });

  if (!existing) return { deleted: false };

  const isPending =
    existing.status === "Pending" &&
    (existing.workflowStatus === "Submitted" || existing.workflowStatus === "Under Review") &&
    !existing.withdrawnAt;
  const isUnlinked =
    existing.incidentLinks.length === 0 &&
    existing._count.duplicateSources === 0 &&
    existing._count.duplicateTargets === 0 &&
    existing._count.aiAuditLogs === 0;

  if (isPending && isUnlinked) {
    await prisma.complaint.delete({ where: { id: existing.id } });
    return {
      deleted: true,
      withdrawn: false,
      id: existing.id,
      ticketCode: existing.ticketCode,
      title: existing.title,
    };
  }

  // Soft-withdraw: preserve ComplaintPolicyState, ComplaintPolicyDecision, timelines, and AiAuditLog rows.
  await prisma.complaint.update({
    where: { id: existing.id },
    data: {
      status: "Withdrawn",
      withdrawnAt: existing.withdrawnAt ?? new Date(),
      verificationNote:
        "Withdrawn by citizen; policy decisions, timeline history, and audit records are preserved.",
    },
  });

  return {
    deleted: false,
    withdrawn: true,
    status: "Withdrawn",
    id: existing.id,
    ticketCode: existing.ticketCode,
    title: existing.title,
  };
}
