import { getPrisma } from "@/backend/database/prisma";
import { stripControlChars } from "@/backend/security/apiGuard";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import {
  formatMaskedTalukaLocation,
  resolveTalukaCentroid,
  stripSensitiveEvidenceMetadata,
} from "@/backend/security/sensitiveMasking";
import { emitCitizenAndOutboxNotifications } from "@/backend/services/notificationOutboxService";
import { REAL_DEPARTMENTS } from "@/lib/departments";
import type {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  EvidenceMetadata,
  TimelineEntry,
} from "@/types/dashboard";
import type {
  AuditTimelineRecord,
  DepartmentPerformanceRow,
  EscalationLevel,
  OfficerAlertItem,
  OfficerGrievanceItem,
  OfficerIncidentItem,
  OfficerNotificationItem,
  OfficerWorkflowStatus,
  ResolutionHistoryItem,
  SlaRecordItem,
  SlaRiskState,
  TrendPoint,
  VerificationQueueItem,
} from "@/types/officer";

const SLA_HOURS_BY_PRIORITY: Record<ComplaintPriority, number> = {
  Critical: 24,
  High: 48,
  Medium: 96,
  Low: 168,
};

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function workflowToCitizenStatus(wf: OfficerWorkflowStatus): ComplaintStatus {
  switch (wf) {
    case "Submitted":
    case "Under Review":
      return "Pending";
    case "Assigned":
    case "In Progress":
    case "Awaiting Verification":
      return "In Progress";
    case "Resolved":
      return "Resolved";
    case "Rejected":
      return "Rejected";
  }
}

function computeSlaMeta(
  createdAt: Date,
  priority: ComplaintPriority,
  workflowStatus: OfficerWorkflowStatus,
  citizenStatus?: ComplaintStatus,
): {
  dueDate: string;
  slaHoursTarget: number;
  remainingHours: number;
  isOverdue: boolean;
  riskState: SlaRiskState;
  escalationStatus: EscalationLevel;
} {
  const slaHoursTarget = SLA_HOURS_BY_PRIORITY[priority] ?? 96;
  const deadlineMs = createdAt.getTime() + slaHoursTarget * 3600_000;
  const dueDate = toIsoDate(new Date(deadlineMs));
  const isClosed =
    workflowStatus === "Resolved" ||
    workflowStatus === "Rejected" ||
    citizenStatus === "Withdrawn";
  const remainingHours = isClosed
    ? 0
    : Math.round((deadlineMs - Date.now()) / 3600_000);

  if (isClosed) {
    return {
      dueDate,
      slaHoursTarget,
      remainingHours: 0,
      isOverdue: false,
      riskState: "Closed",
      escalationStatus: "None",
    };
  }

  if (remainingHours < 0) {
    return {
      dueDate,
      slaHoursTarget,
      remainingHours,
      isOverdue: true,
      riskState: "Overdue",
      escalationStatus:
        remainingHours <= -24 || priority === "Critical"
          ? "Level 2 – Escalation Preview"
          : "Level 1 – Supervisor Preview",
    };
  }

  if (remainingHours <= 24) {
    return {
      dueDate,
      slaHoursTarget,
      remainingHours,
      isOverdue: false,
      riskState: "At Risk",
      escalationStatus: "Level 1 – Supervisor Preview",
    };
  }

  return {
    dueDate,
    slaHoursTarget,
    remainingHours,
    isOverdue: false,
    riskState: "On Track",
    escalationStatus: "None",
  };
}

const OFFICER_EVIDENCE_SUMMARY_SELECT = {
  id: true,
  fileName: true,
  kind: true,
  sizeLabel: true,
  note: true,
  mimeType: true,
  metadataJson: true,
} as const;

function encodeOfficerCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ c: createdAt.toISOString(), i: id }), "utf8").toString(
    "base64url",
  );
}

function decodeOfficerCursor(raw?: string | null): { createdAt: Date; id: string } | null {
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

async function fetchComplaintsWithRelations(options?: {
  cursor?: string | null;
  limit?: number;
  includeAllOpen?: boolean;
}) {
  const prisma = getPrisma();
  const include = {
    // Exclude previewDataUrl from list/overview queries; load images only on single-case detail.
    evidence: {
      orderBy: { createdAt: "asc" as const },
      select: OFFICER_EVIDENCE_SUMMARY_SELECT,
    },
    timeline: { orderBy: { stepOrder: "asc" as const } },
    policyState: {
      select: {
        sensitive: true,
        identityHiding: true,
        taluka: true,
        categoryId: true,
      },
    },
  };

  if (options?.includeAllOpen) {
    // Paginate open complaints in batches so old open cases NEVER disappear past row 200.
    const openRows = [];
    let lastOpen: { createdAt: Date; id: string } | null = null;
    for (let batch = 0; batch < 20; batch += 1) {
      const chunk: Array<{ createdAt: Date; id: string }> = await prisma.complaint.findMany({
        where: {
          status: { notIn: ["Resolved", "Rejected", "Withdrawn"] },
          ...(lastOpen
            ? {
                OR: [
                  { createdAt: { lt: lastOpen.createdAt } },
                  { AND: [{ createdAt: lastOpen.createdAt }, { id: { lt: lastOpen.id } }] },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
        include,
      });
      openRows.push(...chunk);
      if (chunk.length < 100) break;
      lastOpen = { createdAt: chunk[chunk.length - 1].createdAt, id: chunk[chunk.length - 1].id };
    }

    const closedRows = await prisma.complaint.findMany({
      where: { status: { in: ["Resolved", "Rejected", "Withdrawn"] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      include,
    });

    const merged = [...openRows, ...closedRows] as unknown as Array<
      Awaited<ReturnType<typeof prisma.complaint.findMany<{ include: typeof include }>>>[number]
    >;
    merged.sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
    );
    return merged;
  }

  const limit = Math.max(1, Math.min(100, options?.limit ?? 50));
  const decoded = decodeOfficerCursor(options?.cursor);
  return prisma.complaint.findMany({
    where: decoded
      ? {
          OR: [
            { createdAt: { lt: decoded.createdAt } },
            { AND: [{ createdAt: decoded.createdAt }, { id: { lt: decoded.id } }] },
          ],
        }
      : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include,
  });
}

type DbComplaintRow = Omit<
  Awaited<ReturnType<typeof fetchComplaintsWithRelations>>[number],
  "evidence"
> & {
  evidence: Array<{
    id: string;
    fileName: string;
    kind: string;
    sizeLabel: string;
    note: string;
    mimeType: string | null;
    previewDataUrl?: string | null;
    metadataJson: unknown;
  }>;
};

function mapDbRowToOfficerGrievance(row: DbComplaintRow): OfficerGrievanceItem {
  const priority = (row.priority as ComplaintPriority) || "Medium";
  const workflowStatus = (row.workflowStatus as OfficerWorkflowStatus) || "Under Review";
  const status = (row.status as ComplaintStatus) || workflowToCitizenStatus(workflowStatus);
  const sla = computeSlaMeta(row.createdAt, priority, workflowStatus, status);
  const isProtected = Boolean(row.policyState?.sensitive || row.policyState?.identityHiding);
  const maskedLoc = isProtected ? formatMaskedTalukaLocation(row.policyState?.taluka) : null;
  const effectiveWard = maskedLoc ? maskedLoc.ward : row.ward;
  const effectiveLocation = maskedLoc ? maskedLoc.location : row.location;
  const effectiveLandmark = maskedLoc ? undefined : (row.landmark ?? undefined);
  const effectiveCoords = isProtected
    ? resolveTalukaCentroid(row.policyState?.taluka)
    : { lat: row.lat, lng: row.lng };

  // Privacy enforcement: NEVER expose complainant name, email, or UID on the Officer Portal.
  // For sensitive/identityHiding cases, mask street location, landmark, exact home coordinates, and EXIF tags.
  const citizenDetailsNote = `ID ${row.id} · ${row.category} · ${effectiveWard} · ${
    isProtected ? "Protected / Identity-Masked Filing" : "Verified Portal Filing"
  }`;

  const verificationOutcome =
    workflowStatus === "Resolved"
      ? "Verified by citizen"
      : workflowStatus === "Awaiting Verification"
        ? "Awaiting response"
        : undefined;

  const citizenResponseStatus =
    workflowStatus === "Resolved"
      ? "Responded – Confirmed"
      : workflowStatus === "Awaiting Verification"
        ? "No response yet"
        : undefined;

  return {
    id: row.id,
    title: isProtected ? redactPiiForLlm(row.title) : row.title,
    description: isProtected ? redactPiiForLlm(row.description) : row.description,
    category: row.category as ComplaintCategory,
    department: row.department,
    ward: effectiveWard,
    location: effectiveLocation,
    landmark: effectiveLandmark,
    submittedOn: toIsoDate(row.createdAt),
    updatedOn: toIsoDate(row.updatedAt),
    dueDate: sla.dueDate,
    isOverdue: sla.isOverdue,
    status,
    workflowStatus,
    priority,
    assignmentPreviewLabel: row.department,
    citizenDetailsNote,
    relatedIds: [],
    resolutionNotesDraft: row.resolutionNotes ?? [],
    resolutionSummary: row.resolutionSummary ?? undefined,
    resolvedOn: row.resolvedAt ? toIsoDate(row.resolvedAt) : undefined,
    verificationSubmittedOn:
      workflowStatus === "Awaiting Verification" || workflowStatus === "Resolved"
        ? toIsoDate(row.updatedAt)
        : undefined,
    citizenResponseStatus,
    verificationOutcome,
    verificationStatusLabel:
      workflowStatus === "Resolved"
        ? "Resolved and closed in PostgreSQL"
        : workflowStatus === "Awaiting Verification"
          ? "Submitted for citizen verification"
          : row.verificationNote,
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
    coordinates: effectiveCoords,
  };
}

/**
 * Groups real PostgreSQL complaints sharing the same category + ward into live Officer incidents,
 * and annotates relatedIds / incidentRef on each grievance.
 */
function buildIncidentsAndAnnotate(grievances: OfficerGrievanceItem[]): OfficerIncidentItem[] {
  const groups = new Map<string, OfficerGrievanceItem[]>();

  for (const g of grievances) {
    const key = `${g.category}||${g.ward}`;
    const list = groups.get(key) ?? [];
    list.push(g);
    groups.set(key, list);
  }

  const priorityRank: Record<ComplaintPriority, number> = {
    Critical: 0,
    High: 1,
    Medium: 2,
    Low: 3,
  };

  const incidents: OfficerIncidentItem[] = [];
  let index = 1;

  for (const [, list] of groups) {
    // Cluster any ward+category group with 2+ complaints OR any Critical/High active complaint
    const hasHighUrgency = list.some(
      (g) =>
        (g.priority === "Critical" || g.priority === "High") &&
        g.status !== "Resolved" &&
        g.status !== "Rejected",
    );
    if (list.length < 2 && !hasHighUrgency) continue;

    const sorted = [...list].sort(
      (a, b) => priorityRank[a.priority] - priorityRank[b.priority],
    );
    const primary = sorted[0];
    const incId = `INC-DB-${String(index).padStart(3, "0")}`;
    index += 1;

    const ids = sorted.map((g) => g.id);
    for (const g of list) {
      g.incidentRef = incId;
      g.relatedIds = ids.filter((id) => id !== g.id);
    }

    const avgLat = list.reduce((sum, g) => sum + g.coordinates.lat, 0) / list.length;
    const avgLng = list.reduce((sum, g) => sum + g.coordinates.lng, 0) / list.length;
    const allResolved = list.every((g) => g.status === "Resolved" || g.status === "Rejected");
    const anyAwaiting = list.some((g) => g.workflowStatus === "Awaiting Verification");
    const anyInProgress = list.some(
      (g) => g.workflowStatus === "In Progress" || g.workflowStatus === "Assigned",
    );

    const status: OfficerIncidentItem["status"] = allResolved
      ? "Closed (Mock)"
      : anyAwaiting
        ? "Awaiting Verification (Mock)"
        : anyInProgress
          ? "Under Coordination (Mock)"
          : "Suggested (Illustrative)";

    incidents.push({
      id: incId,
      title:
        list.length > 1
          ? `${primary.category} cluster in ${primary.ward} (${list.length} reports)`
          : primary.title,
      summary: `${list.length} citizen complaint${list.length > 1 ? "s" : ""} recorded in PostgreSQL under ${primary.ward} (${primary.category}).`,
      category: primary.category,
      ward: primary.ward,
      locationLabel: `${primary.location} · ${primary.ward}`,
      coordinates: { lat: avgLat, lng: avgLng },
      priority: primary.priority,
      status,
      suggestedDepartment: primary.department,
      relatedGrievanceIds: ids,
      linkedComplaints: sorted.map((g) => ({
        id: g.id,
        title: g.title,
        status: g.status,
        submittedOn: g.submittedOn,
      })),
      impactSummary: `Affects ${primary.ward} — highest urgency is ${primary.priority}.`,
      coordinationActions: [
        `Coordinate field dispatch with ${primary.department}.`,
        `Verify all ${list.length} linked citizen ticket${list.length > 1 ? "s" : ""} upon completion.`,
      ],
      relationshipSource: "Illustrative suggestion (mock – not real AI)",
      detectedOn: primary.submittedOn,
    });
  }

  return incidents;
}

export async function getOfficerGrievancesPageFromDb(options?: {
  cursor?: string | null;
  limit?: number;
}): Promise<{ grievances: OfficerGrievanceItem[]; nextCursor: string | null }> {
  const prisma = getPrisma();
  const limit = Math.max(1, Math.min(100, options?.limit ?? 50));
  const decoded = decodeOfficerCursor(options?.cursor);

  const rows = await prisma.complaint.findMany({
    where: decoded
      ? {
          OR: [
            { createdAt: { lt: decoded.createdAt } },
            { AND: [{ createdAt: decoded.createdAt }, { id: { lt: decoded.id } }] },
          ],
        }
      : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: {
      evidence: {
        orderBy: { createdAt: "asc" },
        select: OFFICER_EVIDENCE_SUMMARY_SELECT,
      },
      timeline: { orderBy: { stepOrder: "asc" } },
      policyState: {
        select: {
          sensitive: true,
          identityHiding: true,
          taluka: true,
          categoryId: true,
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows[pageRows.length - 1];
  return {
    grievances: pageRows.map((r) => mapDbRowToOfficerGrievance(r as unknown as DbComplaintRow)),
    nextCursor: hasMore && last ? encodeOfficerCursor(last.createdAt, last.id) : null,
  };
}

export async function getOfficerGrievancesFromDb(): Promise<{
  grievances: OfficerGrievanceItem[];
  incidents: OfficerIncidentItem[];
  rawRows: DbComplaintRow[];
}> {
  const prisma = getPrisma();
  const [rawRows, dbIncidents] = await Promise.all([
    fetchComplaintsWithRelations({ includeAllOpen: true }),
    prisma.incident.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        complaints: {
          orderBy: { linkedAt: "asc" },
          select: { complaintId: true },
        },
      },
      take: 100,
    }),
  ]);
  const grievances = rawRows.map(mapDbRowToOfficerGrievance);
  const grievanceById = new Map(grievances.map((g) => [g.id, g]));
  const coveredComplaintIds = new Set<string>();
  const persistedIncidents: OfficerIncidentItem[] = [];

  for (const inc of dbIncidents) {
    const ids = inc.complaints.map((c) => c.complaintId);
    const linked = ids
      .map((id) => grievanceById.get(id))
      .filter((g): g is OfficerGrievanceItem => Boolean(g));
    if (linked.length === 0) continue;

    for (const g of linked) {
      coveredComplaintIds.add(g.id);
      g.incidentRef = inc.id;
      g.relatedIds = ids.filter((id) => id !== g.id);
    }

    const avgLat = linked.reduce((s, g) => s + g.coordinates.lat, 0) / linked.length;
    const avgLng = linked.reduce((s, g) => s + g.coordinates.lng, 0) / linked.length;
    const allResolved = linked.every((g) => g.status === "Resolved" || g.status === "Rejected");
    const status: OfficerIncidentItem["status"] = allResolved
      ? "Closed (Mock)"
      : "Under Coordination (Mock)";

    persistedIncidents.push({
      id: inc.id,
      title: inc.title,
      summary: `${linked.length} individual citizen grievance${linked.length > 1 ? "s" : ""} linked by officer review (${inc.status}). Every complaint retains its own unique tracking ID and status history.`,
      category: (inc.category as ComplaintCategory) || linked[0].category,
      ward: inc.sensitive ? "[Masked]" : (inc.ward ?? linked[0].ward),
      locationLabel: inc.sensitive
        ? "[Protected area]"
        : `${inc.areaKey ?? linked[0].ward}${inc.taluka ? ` · ${inc.taluka}` : ""}`,
      coordinates: { lat: avgLat, lng: avgLng },
      priority: linked[0].priority,
      status,
      suggestedDepartment: inc.departmentName ?? linked[0].department,
      relatedGrievanceIds: ids,
      linkedComplaints: linked.map((g) => ({
        id: g.id,
        title: inc.sensitive ? "[Protected report]" : g.title,
        status: g.status,
        submittedOn: g.submittedOn,
      })),
      impactSummary: `${linked.length} linked report${linked.length > 1 ? "s" : ""} under ${inc.departmentName ?? linked[0].department}.`,
      coordinationActions: [
        `Coordinate field dispatch with ${inc.departmentName ?? linked[0].department}.`,
        `Verify all ${linked.length} individual complaint IDs separately before closing.`,
      ],
      relationshipSource: "Verified DB Incident (Officer Approved)",
      detectedOn: toIsoDate(inc.createdAt),
    });
  }

  // Keep illustrative unlinked groups only for complaints not yet linked to a real DB Incident.
  const unlinked = grievances.filter((g) => !coveredComplaintIds.has(g.id));
  const fallbackIncidents = buildIncidentsAndAnnotate(unlinked);

  return {
    grievances,
    incidents: [...persistedIncidents, ...fallbackIncidents],
    rawRows,
  };
}

export async function getOfficerGrievanceByIdFromDb(
  idOrTicket: string,
): Promise<OfficerGrievanceItem | null> {
  const prisma = getPrisma();
  const q = idOrTicket.trim();
  if (!q) return null;

  // Single-case query loads previewDataUrl only on detail view (never in list/overview queries).
  const row = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: q, mode: "insensitive" } },
        { ticketCode: { equals: q, mode: "insensitive" } },
      ],
    },
    include: {
      evidence: { orderBy: { createdAt: "asc" } },
      timeline: { orderBy: { stepOrder: "asc" } },
      policyState: {
        select: {
          sensitive: true,
          identityHiding: true,
          taluka: true,
          categoryId: true,
        },
      },
      incidentLinks: {
        select: {
          incidentId: true,
          incident: {
            select: {
              complaints: {
                select: { complaintId: true },
              },
            },
          },
        },
      },
    },
  });

  if (!row) return null;
  const item = mapDbRowToOfficerGrievance(row as unknown as DbComplaintRow);
  const firstLink = row.incidentLinks[0];
  if (firstLink) {
    item.incidentRef = firstLink.incidentId;
    item.relatedIds = firstLink.incident.complaints
      .map((c) => c.complaintId)
      .filter((cid) => cid !== row.id);
  }
  return item;
}

export async function getOfficerIncidentByIdFromDb(incidentId: string): Promise<{
  incident: OfficerIncidentItem | null;
  relatedGrievances: OfficerGrievanceItem[];
}> {
  const { grievances, incidents } = await getOfficerGrievancesFromDb();
  const incident =
    incidents.find((inc) => inc.id.toLowerCase() === incidentId.trim().toLowerCase()) ?? null;
  const relatedGrievances = incident
    ? grievances.filter((g) => incident.relatedGrievanceIds.includes(g.id))
    : [];
  return { incident, relatedGrievances };
}

export function buildSlaRecords(rawRows: DbComplaintRow[]): SlaRecordItem[] {
  return rawRows.map((row) => {
    const priority = (row.priority as ComplaintPriority) || "Medium";
    const workflowStatus = (row.workflowStatus as OfficerWorkflowStatus) || "Under Review";
    const status = (row.status as ComplaintStatus) || workflowToCitizenStatus(workflowStatus);
    const sla = computeSlaMeta(row.createdAt, priority, workflowStatus, status);
    const isProtected = Boolean(row.policyState?.sensitive || row.policyState?.identityHiding);
    const maskedLoc = isProtected ? formatMaskedTalukaLocation(row.policyState?.taluka) : null;
    return {
      grievanceId: row.id,
      title: isProtected ? redactPiiForLlm(row.title) : row.title,
      priority,
      department: row.department,
      ward: maskedLoc ? maskedLoc.ward : row.ward,
      workflowStatus,
      submittedOn: toIsoDate(row.createdAt),
      deadlineDate: sla.dueDate,
      slaHoursTarget: sla.slaHoursTarget,
      remainingHours: sla.remainingHours,
      riskState: sla.riskState,
      escalationStatus: sla.escalationStatus,
    };
  });
}

export function buildDepartmentPerformance(
  grievances: OfficerGrievanceItem[],
  slaRecords: SlaRecordItem[],
): DepartmentPerformanceRow[] {
  const deptSet = new Set<string>([...REAL_DEPARTMENTS, ...grievances.map((g) => g.department)]);
  return Array.from(deptSet)
    .map((department) => {
      const list = grievances.filter((g) => g.department === department);
      const assigned = list.length;
      const pending = list.filter(
        (g) => g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review",
      ).length;
      const inProgress = list.filter(
        (g) =>
          g.workflowStatus === "Assigned" ||
          g.workflowStatus === "In Progress" ||
          g.workflowStatus === "Awaiting Verification",
      ).length;
      const resolved = list.filter((g) => g.workflowStatus === "Resolved").length;
      const rejected = list.filter((g) => g.workflowStatus === "Rejected").length;
      const overdue = list.filter((g) =>
        slaRecords.some((s) => s.grievanceId === g.id && s.riskState === "Overdue"),
      ).length;
      const resolutionRatePercent = assigned > 0 ? Math.round((resolved / assigned) * 100) : 0;

      return {
        department,
        assigned,
        pending,
        inProgress,
        resolved,
        rejected,
        overdue,
        resolutionRatePercent,
        trendDeltaLabel: assigned === 0 ? "No cases" : overdue > 0 ? "Needs attention" : "Active",
      };
    })
    .sort((a, b) => b.assigned - a.assigned);
}

export function buildVerificationQueue(
  grievances: OfficerGrievanceItem[],
): VerificationQueueItem[] {
  return grievances
    .filter(
      (g) => g.workflowStatus === "Awaiting Verification" || g.workflowStatus === "Resolved",
    )
    .map((g) => ({
      grievanceId: g.id,
      incidentRef: g.incidentRef,
      title: g.title,
      ward: g.ward,
      department: g.department,
      resolutionSummary:
        g.resolutionSummary ||
        g.resolutionNotesDraft[0] ||
        `Field action recorded by ${g.department}.`,
      submittedForVerificationOn: g.verificationSubmittedOn ?? g.updatedOn,
      citizenResponseStatus: g.citizenResponseStatus ?? "No response yet",
      outcome: g.verificationOutcome ?? "Awaiting response",
      requiredAction:
        g.workflowStatus === "Resolved"
          ? "Ready for final closure preview"
          : "Monitor awaiting response",
      hasEvidence: g.evidence.length > 0,
      note: g.verificationStatusLabel,
    }));
}

export function buildResolutionHistory(
  grievances: OfficerGrievanceItem[],
): ResolutionHistoryItem[] {
  return grievances
    .filter((g) => g.status === "Resolved" || g.status === "Rejected")
    .map((g) => ({
      id: g.id,
      title: g.title,
      category: g.category,
      department: g.department,
      resolutionSummary:
        g.resolutionSummary ||
        g.resolutionNotesDraft[0] ||
        (g.status === "Resolved"
          ? `Resolved by ${g.department}.`
          : `Marked as rejected by officer desk.`),
      resolutionDate: g.resolvedOn ?? g.updatedOn,
      verificationOutcome: g.verificationOutcome ?? "Requires officer review",
      finalStatus: g.status === "Rejected" ? "Rejected" : "Resolved",
    }));
}

export function buildAuditEvents(rawRows: DbComplaintRow[]): AuditTimelineRecord[] {
  const events: AuditTimelineRecord[] = [];

  for (const row of rawRows) {
    const isProtected = Boolean(row.policyState?.sensitive || row.policyState?.identityHiding);
    const safeWard = isProtected
      ? formatMaskedTalukaLocation(row.policyState?.taluka).ward
      : row.ward;
    const safeTitle = isProtected ? redactPiiForLlm(row.title) : row.title;

    events.push({
      id: `AUD-CREATE-${row.id}`,
      eventType: "CREATION",
      timestampIso: row.createdAt.toISOString(),
      grievanceId: row.id,
      actorLabel: "Citizen Portal",
      title: `Complaint ${row.id} registered`,
      summary: `${safeTitle} — ${safeWard} (${row.category})`,
    });

    if (row.workflowStatus !== "Submitted" && row.workflowStatus !== "Under Review") {
      events.push({
        id: `AUD-STATUS-${row.id}`,
        eventType:
          row.workflowStatus === "Awaiting Verification"
            ? "RESOLUTION_SUBMITTED"
            : row.workflowStatus === "Resolved"
              ? "REVIEW_OUTCOME"
              : "STATUS_CHANGE",
        timestampIso: row.updatedAt.toISOString(),
        grievanceId: row.id,
        actorLabel: row.department,
        title: `Workflow updated to ${row.workflowStatus}`,
        summary: row.resolutionNotes[0] || `Case ${row.id} transitioned to ${row.workflowStatus}.`,
      });
    }
  }

  return events.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
}

export function buildOfficerAlerts(
  grievances: OfficerGrievanceItem[],
  slaRecords: SlaRecordItem[],
): OfficerAlertItem[] {
  const alerts: OfficerAlertItem[] = [];

  for (const sla of slaRecords) {
    if (sla.riskState === "Overdue") {
      alerts.push({
        id: `ALR-OVR-${sla.grievanceId}`,
        kind: "overdue",
        title: `SLA Overdue: ${sla.title}`,
        grievanceId: sla.grievanceId,
        date: sla.submittedOn,
      });
    }
  }

  for (const g of grievances) {
    if (g.priority === "Critical" && g.status !== "Resolved" && g.status !== "Rejected") {
      alerts.push({
        id: `ALR-CRIT-${g.id}`,
        kind: "critical",
        title: `Critical Priority: ${g.title}`,
        grievanceId: g.id,
        date: g.submittedOn,
      });
    } else if (g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review") {
      alerts.push({
        id: `ALR-REV-${g.id}`,
        kind: "review",
        title: `Pending Review: ${g.title}`,
        grievanceId: g.id,
        date: g.submittedOn,
      });
    }
  }

  return alerts.slice(0, 8);
}

const NOTIF_KIND_RANK: Record<OfficerNotificationItem["kind"], number> = {
  critical: 0,
  overdue: 1,
  review: 2,
  update: 3,
};

export function buildOfficerNotifications(
  grievances: OfficerGrievanceItem[],
  slaRecords: SlaRecordItem[],
): OfficerNotificationItem[] {
  const slaById = new Map<string, SlaRecordItem>(slaRecords.map((s) => [s.grievanceId, s]));
  const items: OfficerNotificationItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: OfficerNotificationItem): void => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  for (const g of grievances) {
    const sla = slaById.get(g.id);
    const isClosed = g.status === "Resolved" || g.status === "Rejected";

    if (sla?.riskState === "Overdue") {
      const hrs = Math.abs(sla.remainingHours);
      pushUnique({
        id: `ONF-OVR-${g.id}`,
        kind: "overdue",
        title: `SLA Overdue: ${g.title}`,
        message: `Exceeded SLA by ${hrs}h in ${g.ward} (${g.department}). Immediate action required.`,
        grievanceId: g.id,
        ward: g.ward,
        department: g.department,
        priority: g.priority,
        workflowStatus: g.workflowStatus,
        date: g.updatedOn,
        href: `/officer/grievances/${g.id}`,
      });
    }

    if (g.priority === "Critical" && !isClosed) {
      pushUnique({
        id: `ONF-CRIT-${g.id}`,
        kind: "critical",
        title: `Critical Priority Case: ${g.title}`,
        message: `High-urgency ${g.category} report filed in ${g.ward} · Assigned to ${g.department}.`,
        grievanceId: g.id,
        ward: g.ward,
        department: g.department,
        priority: g.priority,
        workflowStatus: g.workflowStatus,
        date: g.submittedOn,
        href: `/officer/grievances/${g.id}`,
      });
    }

    if (g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review") {
      pushUnique({
        id: `ONF-REV-${g.id}`,
        kind: "review",
        title: `New Citizen Complaint: ${g.title}`,
        message: `${g.category} issue in ${g.ward} awaiting triage under ${g.department}.`,
        grievanceId: g.id,
        ward: g.ward,
        department: g.department,
        priority: g.priority,
        workflowStatus: g.workflowStatus,
        date: g.submittedOn,
        href: `/officer/grievances/${g.id}`,
      });
    } else {
      const wfKey = g.workflowStatus.replace(/\s+/g, "");
      pushUnique({
        id: `ONF-UPD-${g.id}-${wfKey}`,
        kind: "update",
        title: `Case ${g.workflowStatus}: ${g.title}`,
        message:
          g.resolutionNotesDraft[0] ||
          `${g.department} updated ${g.id} in ${g.ward} to ${g.workflowStatus}.`,
        grievanceId: g.id,
        ward: g.ward,
        department: g.department,
        priority: g.priority,
        workflowStatus: g.workflowStatus,
        date: g.updatedOn,
        href: `/officer/grievances/${g.id}`,
      });
    }
  }

  return items
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return NOTIF_KIND_RANK[a.kind] - NOTIF_KIND_RANK[b.kind];
    })
    .slice(0, 50);
}

export async function getOfficerNotificationsFromDb(): Promise<OfficerNotificationItem[]> {
  const { grievances, rawRows } = await getOfficerGrievancesFromDb();
  const slaRecords = buildSlaRecords(rawRows);
  return buildOfficerNotifications(grievances, slaRecords);
}

export function buildTrendData(grievances: OfficerGrievanceItem[]): TrendPoint[] {
  const byDate = new Map<string, { submitted: number; resolved: number }>();
  for (const g of grievances) {
    const sub = byDate.get(g.submittedOn) ?? { submitted: 0, resolved: 0 };
    sub.submitted += 1;
    byDate.set(g.submittedOn, sub);

    if (g.status === "Resolved") {
      const resDate = g.resolvedOn ?? g.updatedOn;
      const res = byDate.get(resDate) ?? { submitted: 0, resolved: 0 };
      res.resolved += 1;
      byDate.set(resDate, res);
    }
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([date, counts]) => ({
      label: date.slice(5), // MM-DD
      submitted: counts.submitted,
      resolved: counts.resolved,
    }));
}

export interface UpdateOfficerGrievanceInput {
  workflowStatus?: OfficerWorkflowStatus;
  note?: string;
  resolutionSummary?: string;
}

function buildUpdatedTimelineSteps(
  complaintId: string,
  ward: string,
  department: string,
  ticketCode: string,
  createdDate: string,
  workflowStatus: OfficerWorkflowStatus,
  note?: string,
) {
  const today = toIsoDate(new Date());
  const isRejected = workflowStatus === "Rejected";

  const stepState = (stepNum: number): TimelineEntry["state"] => {
    if (isRejected) {
      if (stepNum === 1) return "completed";
      if (stepNum === 2) return "rejected";
      return "upcoming";
    }
    const progressMap: Record<OfficerWorkflowStatus, number> = {
      Submitted: 1,
      "Under Review": 2,
      Assigned: 3,
      "In Progress": 4,
      "Awaiting Verification": 5,
      Resolved: 6,
      Rejected: 2,
    };
    const level = progressMap[workflowStatus];
    if (stepNum < level) return "completed";
    if (stepNum === level) return "current";
    return "upcoming";
  };

  return [
    {
      stepOrder: 1,
      step: "Submitted",
      label: "Complaint Submitted",
      description: `Registered under ${ward} with ID ${complaintId}.`,
      date: createdDate,
      state: stepState(1),
    },
    {
      stepOrder: 2,
      step: "Under Review",
      label: isRejected ? "Case Rejected by Officer" : "Initial Triage & Routing",
      description: isRejected
        ? note || "Marked as rejected after officer review."
        : `Reviewed and routed to ${department}.`,
      date: stepState(2) !== "upcoming" ? today : null,
      state: stepState(2),
    },
    {
      stepOrder: 3,
      step: "Related Check",
      label: "Ward Cluster & Assignment",
      description: `Assigned to ${department} for ward inspection.`,
      date: stepState(3) !== "upcoming" ? today : null,
      state: stepState(3),
    },
    {
      stepOrder: 4,
      step: "Department Action",
      label: "Field Inspection & Resolution",
      description:
        note && (workflowStatus === "In Progress" || workflowStatus === "Awaiting Verification" || workflowStatus === "Resolved")
          ? note
          : `${department} field action (${workflowStatus}).`,
      date: stepState(4) !== "upcoming" ? today : null,
      state: stepState(4),
    },
    {
      stepOrder: 5,
      step: "Verification",
      label: workflowStatus === "Resolved" ? "Resolved & Closed" : "Citizen Confirmation",
      description:
        workflowStatus === "Resolved"
          ? note || "Resolution verified and case closed."
          : "Pending verification after field action completes.",
      date: stepState(5) !== "upcoming" ? today : null,
      state: stepState(5),
    },
  ];
}

export async function updateOfficerGrievanceInDb(
  idOrTicket: string,
  input: UpdateOfficerGrievanceInput,
): Promise<OfficerGrievanceItem | null> {
  const prisma = getPrisma();
  const cleaned = idOrTicket.trim();
  const existing = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: cleaned, mode: "insensitive" } },
        { ticketCode: { equals: cleaned, mode: "insensitive" } },
      ],
    },
  });

  if (!existing) return null;

  const nextWorkflow = (input.workflowStatus ?? existing.workflowStatus) as OfficerWorkflowStatus;
  const nextCitizenStatus = workflowToCitizenStatus(nextWorkflow);
  const trimmedNote = input.note ? stripControlChars(input.note).trim() : "";
  const nextNotes = trimmedNote
    ? [trimmedNote, ...(existing.resolutionNotes ?? [])].slice(0, 50)
    : (existing.resolutionNotes ?? []).slice(0, 50);

  const nextSummary =
    (input.resolutionSummary ? stripControlChars(input.resolutionSummary).trim() : "") ||
    (nextWorkflow === "Awaiting Verification" || nextWorkflow === "Resolved"
      ? trimmedNote || nextNotes[0] || existing.resolutionSummary
      : existing.resolutionSummary);

  const nextVerificationNote =
    nextWorkflow === "Resolved"
      ? "Marked Resolved by officer desk."
      : nextWorkflow === "Awaiting Verification"
        ? "Field work completed — awaiting citizen verification."
        : nextWorkflow === "In Progress"
          ? `Work in progress under ${existing.department}.`
          : nextWorkflow === "Rejected"
            ? trimmedNote || "Closed as rejected after officer review."
            : existing.verificationNote;

  const timelineSteps = buildUpdatedTimelineSteps(
    existing.id,
    existing.ward,
    existing.department,
    existing.ticketCode,
    toIsoDate(existing.createdAt),
    nextWorkflow,
    trimmedNote || nextNotes[0],
  );

  const updated = await prisma.complaint.update({
    where: { id: existing.id },
    data: {
      workflowStatus: nextWorkflow,
      status: nextCitizenStatus,
      resolutionNotes: nextNotes,
      resolutionSummary: nextSummary ?? null,
      verificationNote: nextVerificationNote,
      resolvedAt:
        nextWorkflow === "Resolved" || nextWorkflow === "Rejected"
          ? existing.resolvedAt ?? new Date()
          : null,
      timeline: {
        deleteMany: {},
        create: timelineSteps,
      },
    },
    include: {
      evidence: { orderBy: { createdAt: "asc" } },
      timeline: { orderBy: { stepOrder: "asc" } },
      policyState: {
        select: { sensitive: true, identityHiding: true, taluka: true, categoryId: true },
      },
    },
  });

  const isSensitive = Boolean(
    updated.policyState?.sensitive || updated.policyState?.identityHiding,
  );
  await emitCitizenAndOutboxNotifications({
    complaintId: updated.id,
    recipientUid: updated.submittedByUid,
    recipientEmail: updated.submittedByEmail,
    type: "STATUS_UPDATED",
    title: `Status Updated to ${nextWorkflow} (${updated.id})`,
    message: trimmedNote
      ? `Officer update on ${updated.id}: ${trimmedNote}`
      : `Your complaint ${updated.id} is now marked "${nextWorkflow}" by ${updated.department}.`,
    department: updated.department,
    status: nextWorkflow,
    sensitive: isSensitive,
    detailForOutbox: trimmedNote || undefined,
  });

  return mapDbRowToOfficerGrievance(updated);
}
