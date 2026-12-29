import type {
  ComplaintCategory,
  ComplaintDetail,
  ComplaintPriority,
  EvidencePreview,
} from "@/types/dashboard";

const STORAGE_KEY = "nextciv-submitted-complaints-v1";
const COUNTER_KEY = "nextciv-complaint-counter-v1";
const DELETED_SAMPLES_KEY = "nextciv-deleted-sample-ids-v1";

const CATEGORY_DEPARTMENTS: Record<ComplaintCategory, string> = {
  "Roads & Infrastructure": "Public Works Department",
  "Water Supply": "Municipal Water & Sewerage Board",
  Sanitation: "Solid Waste & Sanitation Department",
  Electricity: "Civic Streetlight & Electrical Division",
  "Public Safety": "Municipal Traffic & Public Safety Cell",
  "Parks & Environment": "Parks & Horticulture Wing",
};

export interface CreateComplaintInput {
  title: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  description: string;
  ward: string;
  location: string;
  landmark?: string;
  coordinates: { lat: number; lng: number };
  evidence: EvidencePreview[];
  submittedByName?: string;
  submittedByEmail?: string;
}

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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

function generateTicketId(existingIds: Set<string>): string {
  const year = new Date().getFullYear();
  let counter = 2001;

  if (typeof window !== "undefined") {
    try {
      const saved = Number.parseInt(window.localStorage.getItem(COUNTER_KEY) ?? "", 10);
      if (Number.isFinite(saved) && saved >= 2001) {
        counter = saved;
      }
    } catch {
      // ignore storage errors
    }
  }

  let candidate = `NXC-${year}-${counter}`;
  while (existingIds.has(candidate)) {
    counter += 1;
    candidate = `NXC-${year}-${counter}`;
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COUNTER_KEY, String(counter + 1));
    } catch {
      // ignore storage errors
    }
  }

  return candidate;
}

export function saveSubmittedComplaint(input: CreateComplaintInput): ComplaintDetail {
  const existing = loadSubmittedComplaints();
  const existingIds = new Set(existing.map((c) => c.id));
  const id = generateTicketId(existingIds);
  const today = getTodayIso();
  const department = CATEGORY_DEPARTMENTS[input.category];

  const record: ComplaintDetail = {
    id,
    title: input.title.trim(),
    category: input.category,
    priority: input.priority,
    description: input.description.trim(),
    ward: input.ward,
    location: input.location.trim(),
    landmark: input.landmark?.trim() || undefined,
    department,
    status: "Pending",
    submittedOn: today,
    updatedOn: today,
    relatedIds: [],
    evidence: input.evidence,
    coordinates: input.coordinates,
    submittedByName: input.submittedByName?.trim() || undefined,
    submittedByEmail: input.submittedByEmail?.trim() || undefined,
    submittedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    verificationNote:
      "Submitted by citizen. Resolution verification will open once the assigned department completes field action.",
    timeline: [
      {
        id: `${id}-step-1`,
        step: "Submitted",
        label: "Complaint Submitted",
        description: `Registered under ${input.ward} with ticket ${id}.`,
        date: today,
        state: "completed",
      },
      {
        id: `${id}-step-2`,
        step: "Under Review",
        label: "Initial Triage & Routing",
        description: `Queued for review and routing to ${department}.`,
        date: today,
        state: "current",
      },
      {
        id: `${id}-step-3`,
        step: "Related Check",
        label: "Nearby Incident Grouping",
        description: "System checks for related citizen reports in the same ward.",
        state: "upcoming",
      },
      {
        id: `${id}-step-4`,
        step: "Department Action",
        label: "Field Inspection & Resolution",
        description: `${department} inspects the site and records corrective action.`,
        state: "upcoming",
      },
      {
        id: `${id}-step-5`,
        step: "Verification",
        label: "Citizen Confirmation",
        description: "You will be asked to confirm whether the issue is resolved.",
        state: "upcoming",
      },
    ],
  };

  if (typeof window !== "undefined") {
    try {
      const next = [record, ...existing].slice(0, 50);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }

  return record;
}

export function deleteSubmittedComplaint(id: string): ComplaintDetail[] {
  const next = loadSubmittedComplaints().filter((c) => c.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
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
    } catch {
      // ignore storage errors
    }
  }
  return next;
}
