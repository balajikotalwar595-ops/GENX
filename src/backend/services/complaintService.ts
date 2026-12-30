import crypto from "node:crypto";
import { getPrisma } from "@/backend/database/prisma";
import type { CreateComplaintPayload } from "@/backend/validators/complaint";
import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  ComplaintStatus,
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

const CATEGORY_CODES: Record<ComplaintCategory, string> = {
  "Roads & Infrastructure": "RDS",
  "Water Supply": "WTR",
  Sanitation: "SAN",
  Electricity: "ELC",
  "Public Safety": "SAF",
  "Parks & Environment": "PRK",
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

function generateUniqueTicketCode(category: ComplaintCategory): string {
  const code = CATEGORY_CODES[category] ?? "CIV";
  const token = crypto.randomBytes(4).toString("hex").toUpperCase().slice(0, 6);
  return `TKT-${code}-${token}`;
}

async function generateUniqueComplaintId(): Promise<string> {
  const prisma = getPrisma();
  const year = new Date().getFullYear();
  const count = await prisma.complaint.count();
  let seq = 2001 + count;

  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = `NXC-${year}-${seq}`;
    const exists = await prisma.complaint.findUnique({
      where: { id: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
    seq += 1;
  }

  return `NXC-${year}-${crypto.randomInt(10000, 99999)}`;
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
    },
  });
}

function mapComplaintToDetail(
  row: NonNullable<PrismaComplaintWithRelations>,
): ComplaintDetail {
  return {
    id: row.id,
    ticketCode: row.ticketCode,
    title: row.title,
    description: row.description,
    category: row.category as ComplaintCategory,
    priority: row.priority as ComplaintPriority,
    status: row.status as ComplaintStatus,
    ward: row.ward,
    location: row.location,
    landmark: row.landmark ?? undefined,
    department: row.department,
    submittedOn: toIsoDate(row.createdAt),
    updatedOn: toIsoDate(row.updatedAt),
    submittedAt: toTimeLabel(row.createdAt),
    submittedByName: row.submittedByName ?? undefined,
    submittedByEmail: row.submittedByEmail ?? undefined,
    relatedIds: [],
    verificationNote: row.verificationNote,
    coordinates: {
      lat: row.lat,
      lng: row.lng,
    },
    evidence: row.evidence.map((ev) => ({
      id: ev.id,
      fileName: ev.fileName,
      kind: ev.kind === "Document" ? "Document" : "Photo",
      sizeLabel: ev.sizeLabel,
      note: ev.note,
    })),
    timeline: row.timeline.map((step) => ({
      id: step.id,
      step: step.step as TimelineEntry["step"],
      label: step.label,
      description: step.description,
      date: step.date ?? undefined,
      state: step.state as TimelineEntry["state"],
    })),
  };
}

export async function listComplaintsFromDb(email?: string): Promise<ComplaintDetail[]> {
  const prisma = getPrisma();
  const rows = await prisma.complaint.findMany({
    where: email
      ? { submittedByEmail: { equals: email.trim(), mode: "insensitive" } }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      evidence: { orderBy: { createdAt: "asc" } },
      timeline: { orderBy: { stepOrder: "asc" } },
    },
  });
  return rows.map(mapComplaintToDetail);
}

export async function findComplaintInDb(idOrTicket: string): Promise<ComplaintDetail | null> {
  const cleaned = idOrTicket.trim();
  if (!cleaned) return null;

  const exact = await fetchOneRaw(cleaned);
  if (exact) return mapComplaintToDetail(exact);

  // Fallback partial match (e.g. searching last 4 digits or partial ticket code)
  const prisma = getPrisma();
  const partial = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { contains: cleaned, mode: "insensitive" } },
        { ticketCode: { contains: cleaned, mode: "insensitive" } },
      ],
    },
    orderBy: { createdAt: "desc" },
    include: {
      evidence: { orderBy: { createdAt: "asc" } },
      timeline: { orderBy: { stepOrder: "asc" } },
    },
  });
  return partial ? mapComplaintToDetail(partial) : null;
}

export async function createComplaintInDb(
  payload: CreateComplaintPayload,
): Promise<ComplaintDetail> {
  const prisma = getPrisma();
  const category = payload.category as ComplaintCategory;
  const department = CATEGORY_DEPARTMENTS[category];
  const id = await generateUniqueComplaintId();

  let ticketCode = generateUniqueTicketCode(category);
  for (let attempt = 0; attempt < 15; attempt++) {
    const exists = await prisma.complaint.findUnique({
      where: { ticketCode },
      select: { id: true },
    });
    if (!exists) break;
    ticketCode = generateUniqueTicketCode(category);
  }

  const today = toIsoDate(new Date());

  const created = await prisma.complaint.create({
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
      evidence: {
        create: payload.evidence.map((ev) => ({
          fileName: ev.fileName,
          kind: ev.kind,
          sizeLabel: ev.sizeLabel,
          note: ev.note,
        })),
      },
      timeline: {
        create: [
          {
            stepOrder: 1,
            step: "Submitted",
            label: "Complaint Submitted",
            description: `Registered under ${payload.ward} with ticket ${ticketCode} (${id}).`,
            date: today,
            state: "completed",
          },
          {
            stepOrder: 2,
            step: "Under Review",
            label: "Initial Triage & Routing",
            description: `Queued for review and routing to ${department}.`,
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
    },
  });

  return mapComplaintToDetail(created);
}

export async function deleteComplaintFromDb(
  idOrTicket: string,
): Promise<{ deleted: boolean; id?: string; ticketCode?: string; title?: string }> {
  const existing = await fetchOneRaw(idOrTicket);
  if (!existing) return { deleted: false };

  const prisma = getPrisma();
  await prisma.complaint.delete({ where: { id: existing.id } });
  return {
    deleted: true,
    id: existing.id,
    ticketCode: existing.ticketCode,
    title: existing.title,
  };
}
