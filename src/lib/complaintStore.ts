import { addNotification, removeNotificationsForComplaint } from "@/lib/notificationStore";
import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  EvidencePreview,
} from "@/types/dashboard";

const STORAGE_KEY = "nextciv-submitted-complaints-v1";
const DELETED_SAMPLES_KEY = "nextciv-deleted-sample-ids-v1";
export const COMPLAINTS_UPDATED_EVENT = "nextciv-complaints-updated";

function notifyComplaintsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(COMPLAINTS_UPDATED_EVENT));
  }
}

const CATEGORY_CODES: Record<ComplaintCategory, string> = {
  "Roads & Infrastructure": "RDS",
  "Water Supply": "WTR",
  Sanitation: "SAN",
  Electricity: "ELC",
  "Public Safety": "SAF",
  "Parks & Environment": "PRK",
};

/**
 * FNV-1a 32-bit hash encoded to fixed 6-character Base36 uppercase token.
 */
function fnv1aBase36(seed: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(-6);
}

/**
 * Returns the unique algorithmic Ticket ID for any complaint (e.g. TKT-SAN-4K9M2X).
 * Uses persisted `ticketCode` from PostgreSQL if present, otherwise derives a stable hash for sample rows.
 */
export function getTicketCode(complaint: {
  id: string;
  ticketCode?: string;
  title: string;
  category: ComplaintCategory;
  submittedOn: string;
}): string {
  if (complaint.ticketCode) return complaint.ticketCode;
  const catCode = CATEGORY_CODES[complaint.category] ?? "CIV";
  const token = fnv1aBase36(
    `${complaint.id}|${complaint.category}|${complaint.title}|${complaint.submittedOn}`,
  );
  return `TKT-${catCode}-${token}`;
}

export interface CreateComplaintInput {
  title: string;
  category: ComplaintCategory;
  categoryId?: string;
  priority: ComplaintPriority;
  description: string;
  ward: string;
  taluka?: string;
  location: string;
  landmark?: string;
  coordinates: { lat: number; lng: number };
  evidence: EvidencePreview[];
  submittedByUid?: string;
  submittedByName?: string;
  submittedByEmail?: string;
}

/** Fetches citizen complaints saved in PostgreSQL (scoped to user email when provided). */
export async function fetchComplaintsFromApi(email?: string): Promise<ComplaintDetail[]> {
  try {
    const qs = email?.trim() ? `?email=${encodeURIComponent(email.trim())}` : "";
    const response = await fetch(`/api/complaints${qs}`, { cache: "no-store" });
    if (!response.ok) return [];
    const data = (await response.json()) as { complaints?: ComplaintDetail[] };
    return Array.isArray(data.complaints) ? data.complaints : [];
  } catch {
    return [];
  }
}

/** Saves a new citizen complaint directly into PostgreSQL via POST /api/complaints. */
export async function createComplaintViaApi(
  input: CreateComplaintInput,
): Promise<ComplaintDetail> {
  const response = await fetch("/api/complaints", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const data = (await response.json().catch(() => ({}))) as {
    complaint?: ComplaintDetail;
    error?: string;
  };

  if (!response.ok || !data.complaint) {
    throw new Error(data.error || "Could not save complaint to PostgreSQL.");
  }

  const saved = data.complaint;
  const ticket = getTicketCode(saved);

  addNotification({
    title: `Complaint Registered (${ticket})`,
    message: `"${saved.title}" saved in database under ${saved.ward} and queued for ${saved.department}.`,
    category: "Status",
    complaintId: saved.id,
    href: `/track?id=${encodeURIComponent(ticket)}`,
  });

  notifyComplaintsUpdated();
  return saved;
}

/** Fetches a single complaint from PostgreSQL by Reference ID (NXC-...) or Ticket ID (TKT-...). */
export async function fetchComplaintByIdFromApi(
  idOrTicket: string,
): Promise<ComplaintDetail | null> {
  const cleaned = idOrTicket.trim();
  if (!cleaned) return null;
  try {
    const response = await fetch(`/api/complaints/${encodeURIComponent(cleaned)}`, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { complaint?: ComplaintDetail };
    return data.complaint ?? null;
  } catch {
    return null;
  }
}

/** Deletes a complaint from PostgreSQL via DELETE /api/complaints/[id]. */
export async function deleteComplaintViaApi(
  idOrTicket: string,
  title?: string,
): Promise<boolean> {
  const response = await fetch(`/api/complaints/${encodeURIComponent(idOrTicket)}`, {
    method: "DELETE",
  });
  if (!response.ok) return false;

  const data = (await response.json().catch(() => ({}))) as {
    deleted?: boolean;
    id?: string;
    ticketCode?: string;
    title?: string;
  };

  const label = data.ticketCode || data.id || idOrTicket;
  const finalTitle = data.title || title;

  removeNotificationsForComplaint(data.id || idOrTicket);
  addNotification({
    title: `Complaint Deleted (${label})`,
    message: finalTitle
      ? `"${finalTitle}" was deleted from the database.`
      : `Complaint ${label} was deleted from the database.`,
    category: "System",
    href: "/complaints",
  });

  notifyComplaintsUpdated();
  return Boolean(data.deleted);
}

/** Legacy local fallback reader (if any older items exist locally). */
export function loadSubmittedComplaints(): ComplaintDetail[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ComplaintDetail[]) : [];
  } catch {
    return [];
  }
}

export function loadDeletedSampleIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DELETED_SAMPLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function hideSampleComplaint(id: string): string[] {
  const existing = loadDeletedSampleIds();
  if (existing.includes(id)) return existing;
  const next = [...existing, id];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DELETED_SAMPLES_KEY, JSON.stringify(next));
      removeNotificationsForComplaint(id);
      addNotification({
        title: `Complaint Deleted (${id})`,
        message: `Complaint ${id} was removed from your My Complaints list.`,
        category: "System",
        href: "/complaints",
      });
      notifyComplaintsUpdated();
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function mergeDbAndSampleComplaints(
  dbComplaints: ComplaintDetail[],
  sampleComplaints: ComplaintDetail[],
  deletedSampleIds: string[],
): ComplaintDetail[] {
  const deletedSet = new Set(deletedSampleIds);
  const seen = new Set<string>();
  const merged: ComplaintDetail[] = [];

  for (const item of dbComplaints) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  for (const item of sampleComplaints) {
    if (!deletedSet.has(item.id) && !seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}
