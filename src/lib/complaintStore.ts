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

/**
 * Returns the single unified Complaint / Tracking ID for any complaint
 * (e.g. `MH-NAN-VIS-2026-A7K2`, or legacy `NXC-2026-2001`).
 * Never generates a separate `TKT-...` code.
 */
export function getTicketCode(complaint: {
  id: string;
  ticketCode?: string;
  title?: string;
  category?: ComplaintCategory;
  submittedOn?: string;
}): string {
  return complaint.id;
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
  const complaintId = saved.id;

  addNotification({
    title: `Complaint Registered (${complaintId})`,
    message: `"${saved.title}" saved in database under ${saved.ward} and queued for ${saved.department}.`,
    category: "Status",
    complaintId,
    href: `/track?id=${encodeURIComponent(complaintId)}`,
  });

  notifyComplaintsUpdated();
  return saved;
}

/** Fetches a single complaint from PostgreSQL by its unified ID (or legacy ID/ticketCode). */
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

export interface DeleteComplaintApiOutcome {
  ok: boolean;
  deleted: boolean;
  withdrawn: boolean;
  id?: string;
}

/** Deletes (while Pending & unlinked) or soft-withdraws a complaint via DELETE /api/complaints/[id]. */
export async function deleteComplaintViaApi(
  idOrTicket: string,
  title?: string,
): Promise<boolean> {
  const outcome = await deleteOrWithdrawComplaintViaApi(idOrTicket, title);
  return outcome.ok;
}

export async function deleteOrWithdrawComplaintViaApi(
  idOrTicket: string,
  title?: string,
): Promise<DeleteComplaintApiOutcome> {
  const response = await fetch(`/api/complaints/${encodeURIComponent(idOrTicket)}`, {
    method: "DELETE",
  });
  if (!response.ok) return { ok: false, deleted: false, withdrawn: false };

  const data = (await response.json().catch(() => ({}))) as {
    deleted?: boolean;
    withdrawn?: boolean;
    id?: string;
    ticketCode?: string;
    title?: string;
  };

  const label = data.id || idOrTicket;
  const finalTitle = data.title || title;
  const wasWithdrawn = Boolean(data.withdrawn && !data.deleted);

  if (!wasWithdrawn) {
    removeNotificationsForComplaint(data.id || idOrTicket);
  }
  addNotification({
    title: wasWithdrawn ? `Complaint Withdrawn (${label})` : `Complaint Deleted (${label})`,
    message: wasWithdrawn
      ? finalTitle
        ? `"${finalTitle}" was marked Withdrawn; policy decisions and audit records remain preserved.`
        : `Complaint ${label} was marked Withdrawn.`
      : finalTitle
        ? `"${finalTitle}" was deleted from the database.`
        : `Complaint ${label} was deleted from the database.`,
    category: "System",
    href: "/complaints",
  });

  notifyComplaintsUpdated();
  return {
    ok: Boolean(data.deleted || data.withdrawn),
    deleted: Boolean(data.deleted),
    withdrawn: wasWithdrawn,
    id: data.id,
  };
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
