export type ComplaintStatus = "Pending" | "In Progress" | "Resolved" | "Rejected";

export type ComplaintCategory =
  | "Roads & Infrastructure"
  | "Water Supply"
  | "Sanitation"
  | "Electricity"
  | "Public Safety"
  | "Parks & Environment";

export interface Complaint {
  id: string;
  title: string;
  category: ComplaintCategory;
  submittedOn: string; // ISO date (YYYY-MM-DD)
  status: ComplaintStatus;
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
  | "track"
  | "notifications"
  | "profile"
  | "settings";

export interface NavItem {
  key: NavKey;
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
}
