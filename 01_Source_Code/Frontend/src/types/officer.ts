import type {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  EvidencePreview,
  TimelineEntry,
} from "./dashboard";

export type OfficerNavKey =
  | "overview"
  | "assignedGrievances"
  | "incidents"
  | "hotspots"
  | "departments"
  | "sla"
  | "verification"
  | "audit"
  | "notifications"
  | "settings";

export type OfficerWorkflowStatus =
  | "Submitted"
  | "Under Review"
  | "Assigned"
  | "In Progress"
  | "Awaiting Verification"
  | "Resolved"
  | "Rejected";

export type VerificationOutcome =
  | "Verified by citizen"
  | "Disputed by citizen"
  | "Awaiting response"
  | "Requires officer review";

export type CitizenResponseState =
  | "Responded – Confirmed"
  | "Responded – Disputed"
  | "No response yet"
  | "Flagged for review";

export type IncidentStatus =
  | "Suggested (Illustrative)"
  | "Under Coordination (Mock)"
  | "Awaiting Verification (Mock)"
  | "Closed (Mock)";

export type SlaRiskState = "Overdue" | "At Risk" | "On Track" | "Closed";

export type EscalationLevel =
  | "Level 2 – Escalation Preview"
  | "Level 1 – Supervisor Preview"
  | "None";

export type AuditEventType =
  | "CREATION"
  | "ASSIGNMENT"
  | "OFFICER_REVIEW"
  | "STATUS_CHANGE"
  | "INCIDENT_SUGGESTION"
  | "RESOLUTION_SUBMITTED"
  | "CITIZEN_FEEDBACK"
  | "REVIEW_OUTCOME";

export interface OfficerProfile {
  displayLabel: string;
  roleLabel: string;
  departmentScope: string;
  initials: string;
}

export interface OfficerGrievanceItem {
  id: string; // Preserves unique individual citizen complaint ID
  title: string;
  description: string;
  category: ComplaintCategory;
  department: string;
  ward: string;
  location: string;
  landmark?: string;
  submittedOn: string; // ISO date (YYYY-MM-DD)
  updatedOn: string; // ISO date (YYYY-MM-DD)
  dueDate?: string; // Illustrative SLA deadline ISO date
  isOverdue?: boolean;
  status: ComplaintStatus;
  workflowStatus: OfficerWorkflowStatus;
  priority: ComplaintPriority;
  assignmentPreviewLabel: string;
  citizenDetailsNote: string; // Non-PII submission context only
  relatedIds: string[];
  incidentRef?: string;
  resolutionNotesDraft: string[];
  resolutionSummary?: string;
  resolvedOn?: string;
  verificationSubmittedOn?: string;
  citizenResponseStatus?: CitizenResponseState;
  verificationOutcome?: VerificationOutcome;
  verificationStatusLabel: string;
  evidence: EvidencePreview[];
  timeline: TimelineEntry[];
  // Approximate area-level coordinates only (no exact home address coordinates)
  coordinates: {
    lat: number;
    lng: number;
  };
}

export interface OfficerIncidentItem {
  id: string; // e.g. INC-DEMO-014
  title: string;
  summary: string;
  category: ComplaintCategory;
  ward: string;
  locationLabel: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  priority: ComplaintPriority;
  status: IncidentStatus;
  suggestedDepartment: string;
  relatedGrievanceIds: string[];
  linkedComplaints?: Array<{
    id: string;
    title: string;
    status: string;
    submittedOn: string;
    matchPercent?: number;
  }>;
  impactSummary: string;
  coordinationActions: string[];
  relationshipSource:
    | "Illustrative suggestion (mock – not real AI)"
    | "Verified DB Incident (Officer Approved)";
  detectedOn: string;
}

export interface ResolutionHistoryItem {
  id: string;
  title: string;
  category: ComplaintCategory;
  department: string;
  resolutionSummary: string;
  resolutionDate: string;
  verificationOutcome: VerificationOutcome;
  finalStatus: "Resolved" | "Rejected";
}

export interface VerificationQueueItem {
  grievanceId: string;
  incidentRef?: string;
  title: string;
  ward: string;
  department: string;
  resolutionSummary: string;
  submittedForVerificationOn: string;
  citizenResponseStatus: CitizenResponseState;
  outcome: VerificationOutcome;
  requiredAction:
    | "Monitor awaiting response"
    | "Review citizen dispute"
    | "Complete officer review"
    | "Ready for final closure preview";
  hasEvidence: boolean;
  note: string;
}

export interface TrendPoint {
  label: string;
  submitted: number;
  resolved: number;
}

export interface OfficerAlertItem {
  id: string;
  kind: "critical" | "overdue" | "disputed" | "review";
  title: string;
  grievanceId: string;
  date: string;
}

export type OfficerNotificationKind = "critical" | "overdue" | "review" | "update";

export interface OfficerNotificationItem {
  id: string;
  kind: OfficerNotificationKind;
  title: string;
  message: string;
  grievanceId: string;
  ward: string;
  department: string;
  priority: ComplaintPriority;
  workflowStatus: OfficerWorkflowStatus;
  date: string; // ISO date YYYY-MM-DD
  href: string;
}

export interface DepartmentPerformanceRow {
  department: string;
  assigned: number;
  pending: number;
  inProgress: number;
  resolved: number;
  rejected: number;
  overdue: number;
  resolutionRatePercent: number;
  trendDeltaLabel: string; // Illustrative prototype trend string
}

export interface SlaRecordItem {
  grievanceId: string;
  title: string;
  priority: ComplaintPriority;
  department: string;
  ward: string;
  workflowStatus: OfficerWorkflowStatus;
  submittedOn: string;
  deadlineDate: string; // ISO date (YYYY-MM-DD)
  slaHoursTarget: number;
  remainingHours: number; // Negative when overdue, computed vs MOCK_REFERENCE_DATE
  riskState: SlaRiskState;
  escalationStatus: EscalationLevel;
}

export interface AuditTimelineRecord {
  id: string;
  eventType: AuditEventType;
  timestampIso: string; // YYYY-MM-DDTHH:mmZ deterministic mock timestamp
  grievanceId?: string;
  incidentId?: string;
  actorLabel: string; // Non-PII role label only (e.g., "System Prototype", "Department Desk (Mock)")
  title: string;
  summary: string;
}
