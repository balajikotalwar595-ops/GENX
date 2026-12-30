export type ComplaintStatus = "Pending" | "In Progress" | "Resolved" | "Rejected";

export type ComplaintPriority = "Low" | "Medium" | "High" | "Critical";

export type ComplaintCategory =
  | "Roads & Infrastructure"
  | "Water Supply"
  | "Sanitation"
  | "Electricity"
  | "Public Safety"
  | "Parks & Environment";

export interface Complaint {
  id: string;
  ticketCode?: string;
  title: string;
  category: ComplaintCategory;
  submittedOn: string; // ISO date (YYYY-MM-DD)
  status: ComplaintStatus;
}

export interface TimelineEntry {
  id: string;
  step: "Submitted" | "Under Review" | "Related Check" | "Department Action" | "Verification";
  label: string;
  description: string;
  date?: string; // ISO date (YYYY-MM-DD)
  state: "completed" | "current" | "upcoming" | "rejected";
}

export interface EvidencePreview {
  id: string;
  fileName: string;
  kind: "Photo" | "Document";
  sizeLabel: string;
  note: string;
}

export interface ComplaintDetail extends Complaint {
  description: string;
  priority: ComplaintPriority;
  ward: string;
  location: string;
  landmark?: string;
  department: string;
  updatedOn: string;
  relatedIds: string[];
  incidentRef?: string; // Illustrative common incident group code (never replaces ticket ID)
  evidence: EvidencePreview[];
  timeline: TimelineEntry[];
  verificationNote: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  submittedByName?: string;
  submittedByEmail?: string;
  submittedAt?: string;
}

export interface IncidentSuggestionGroup {
  code: string;
  title: string;
  category: ComplaintCategory;
  ward: string;
  department: string;
  status: "Suggested (Illustrative)" | "Under Coordination (Mock)" | "Verification Pending (Mock)";
  summary: string;
  complaintIds: string[];
  caveat: string;
}

export type StatTone = "brand" | "amber" | "sky" | "emerald";

export interface StatItem {
  key: "total" | "pending" | "inProgress" | "resolved";
  label: string;
  value: number;
  helper: string;
  tone: StatTone;
}

export type NavKey =
  | "dashboard"
  | "complaints"
  | "submit"
  | "track"
  | "notifications"
  | "profile"
  | "settings";

export interface NavItem {
  key: string;
  label: string;
  href: string;
  badge?: number;
}

export type QuickActionKey = "submit" | "track" | "notifications";

export interface QuickAction {
  key: QuickActionKey;
  title: string;
  description: string;
  href: string;
}

export interface Citizen {
  name: string;
  citizenId: string;
  initials: string;
  unreadNotifications: number;
  email?: string;
  phone?: string;
  ward?: string;
  address?: string;
  joinedOn?: string;
  isMockVerified?: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: "Status" | "Incident" | "Verification" | "System";
  date: string; // ISO date (YYYY-MM-DD)
  read: boolean;
  href?: string;
  complaintId?: string;
}
