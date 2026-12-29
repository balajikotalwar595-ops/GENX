import type { Citizen, Complaint, NavItem, QuickAction, StatItem } from "@/types/dashboard";

/**
 * Sample data for UI demonstration only.
 * No API, database or backend service is connected.
 */

export const citizen: Citizen = {
  name: "Aarav Sharma",
  citizenId: "CIT-20481",
  initials: "AS",
  unreadNotifications: 3,
};

export const navItems: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "#" },
  { key: "complaints", label: "My Complaints", href: "#", badge: 24 },
  { key: "track", label: "Track Complaint", href: "#" },
  { key: "notifications", label: "Notifications", href: "#", badge: 3 },
  { key: "profile", label: "Profile", href: "#" },
  { key: "settings", label: "Settings", href: "#" },
];

export const complaintStats: StatItem[] = [
  { key: "total", label: "Total Complaints", value: 24, helper: "+3 this month", tone: "brand" },
  { key: "pending", label: "Pending", value: 5, helper: "Awaiting review", tone: "amber" },
  { key: "inProgress", label: "In Progress", value: 7, helper: "Assigned to officers", tone: "sky" },
  { key: "resolved", label: "Resolved", value: 12, helper: "50% resolution rate", tone: "emerald" },
];

export const recentComplaints: Complaint[] = [
  {
    id: "NXC-2026-1048",
    title: "Large pothole near Sector 12 main junction",
    category: "Roads & Infrastructure",
    submittedOn: "2026-12-27",
    status: "In Progress",
  },
  {
    id: "NXC-2026-1041",
    title: "Irregular drinking water supply in Ward 7",
    category: "Water Supply",
    submittedOn: "2026-12-24",
    status: "Pending",
  },
  {
    id: "NXC-2026-1033",
    title: "Streetlights not working on MG Road",
    category: "Electricity",
    submittedOn: "2026-12-20",
    status: "Resolved",
  },
  {
    id: "NXC-2026-1027",
    title: "Garbage not collected for over a week",
    category: "Sanitation",
    submittedOn: "2026-12-17",
    status: "In Progress",
  },
  {
    id: "NXC-2026-1019",
    title: "Broken benches and fencing at Central Park",
    category: "Parks & Environment",
    submittedOn: "2026-12-12",
    status: "Resolved",
  },
  {
    id: "NXC-2026-1012",
    title: "Unauthorised parking blocking footpath",
    category: "Public Safety",
    submittedOn: "2026-12-08",
    status: "Rejected",
  },
];

export const quickActions: QuickAction[] = [
  {
    key: "submit",
    title: "Submit New Complaint",
    description: "Report a civic issue in your area in under 2 minutes.",
    href: "#",
  },
  {
    key: "track",
    title: "Track Complaint",
    description: "Check real-time progress using your complaint ID.",
    href: "#",
  },
  {
    key: "notifications",
    title: "View Notifications",
    description: "See updates and responses from local authorities.",
    href: "#",
  },
];
