import { complaintDetails } from "./dashboard";
import type { NavItem } from "@/types/dashboard";
import type { OfficerGrievanceItem, OfficerProfile } from "@/types/officer";

/**
 * Officer Portal frontend prototype data.
 * Mock only — no real authentication, assignment, or department workflow is connected.
 */

export const officerProfile: OfficerProfile = {
  displayLabel: "Officer Preview Mode",
  roleLabel: "Simulated Desk View (No Auth)",
  departmentScope: "All Sample Departments",
  initials: "OP",
};

export const officerNavItems: NavItem[] = [
  { key: "officerDashboard", label: "Officer Dashboard", href: "/officer" },
  {
    key: "assignedGrievances",
    label: "Assigned Grievances",
    href: "/officer/grievances",
    badge: complaintDetails.filter((c) => c.status !== "Rejected").length,
  },
  { key: "citizenPortal", label: "Citizen Portal", href: "/" },
];

export const officerGrievances: OfficerGrievanceItem[] = complaintDetails.map((item) => ({
  id: item.id,
  title: item.title,
  description: item.description,
  category: item.category,
  department: item.department,
  ward: item.ward,
  location: item.location,
  submittedOn: item.submittedOn,
  updatedOn: item.updatedOn,
  status: item.status,
  priority: item.priority,
  assignmentPreviewLabel:
    item.status === "Pending"
      ? "Unassigned (simulated queue)"
      : "No real officer assigned (illustrative department view)",
  relatedIds: item.relatedIds,
  incidentRef: item.incidentRef,
  resolutionNotesDraft:
    item.status === "In Progress"
      ? [
          "Sample internal note placeholder: field inspection scheduling not connected to a backend.",
        ]
      : item.status === "Resolved"
        ? [
            "Sample internal note placeholder: marked resolved in static demo data only.",
          ]
        : [],
  verificationStatusLabel: item.verificationNote,
  evidence: item.evidence,
  timeline: item.timeline,
}));

export function getOfficerGrievanceById(id: string): OfficerGrievanceItem | undefined {
  return officerGrievances.find((item) => item.id.toLowerCase() === id.trim().toLowerCase());
}

export const OFFICER_DEPARTMENTS = Array.from(
  new Set(officerGrievances.map((item) => item.department)),
);
