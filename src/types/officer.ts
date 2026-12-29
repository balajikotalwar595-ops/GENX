import type {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  EvidencePreview,
  TimelineEntry,
} from "./dashboard";

export type OfficerNavKey = "officerDashboard" | "assignedGrievances" | "citizenPortal";

export interface OfficerProfile {
  displayLabel: string; // Explicitly labeled as demo preview identity
  roleLabel: string;
  departmentScope: string;
  initials: string;
}

export interface OfficerGrievanceItem {
  id: string; // Preserves individual citizen complaint ID
  title: string;
  description: string;
  category: ComplaintCategory;
  department: string;
  ward: string;
  location: string;
  submittedOn: string; // ISO date (YYYY-MM-DD)
  updatedOn: string; // ISO date (YYYY-MM-DD)
  status: ComplaintStatus;
  priority: ComplaintPriority;
  assignmentPreviewLabel: string; // Clearly states simulated/mock assignment
  relatedIds: string[];
  incidentRef?: string;
  resolutionNotesDraft: string[];
  verificationStatusLabel: string;
  evidence: EvidencePreview[];
  timeline: TimelineEntry[];
}
