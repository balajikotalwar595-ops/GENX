import type {
  AuditEventType,
  CitizenResponseState,
  EscalationLevel,
  IncidentStatus,
  OfficerWorkflowStatus,
  SlaRiskState,
  VerificationOutcome,
  VerificationQueueItem,
} from "@/types/officer";

type Translator = (key: string) => string;

export function translateWorkflowStatus(status: OfficerWorkflowStatus, t: Translator): string {
  switch (status) {
    case "Submitted":
      return t("officerOps.wfSubmitted");
    case "Under Review":
      return t("officerOps.wfUnderReview");
    case "Assigned":
      return t("officerOps.wfAssigned");
    case "In Progress":
      return t("officerOps.wfInProgress");
    case "Awaiting Verification":
      return t("officerOps.wfAwaitingVerification");
    case "Resolved":
      return t("officerOps.wfResolved");
    case "Rejected":
      return t("officerOps.wfRejected");
  }
}

export function workflowStatusStyle(status: OfficerWorkflowStatus): string {
  switch (status) {
    case "Submitted":
    case "Under Review":
    case "Awaiting Verification":
      return "bg-warning-soft text-warning-text ring-warning-ring";
    case "Assigned":
    case "In Progress":
      return "bg-info-soft text-info-text ring-info-ring";
    case "Resolved":
      return "bg-accent-soft text-accent-text ring-accent-ring";
    case "Rejected":
      return "bg-danger-soft text-danger-text ring-danger-ring";
  }
}

export function translateIncidentStatus(status: IncidentStatus, t: Translator): string {
  switch (status) {
    case "Suggested (Illustrative)":
      return t("officerOps.incidentStatusSuggested");
    case "Under Coordination (Mock)":
      return t("officerOps.incidentStatusCoordination");
    case "Awaiting Verification (Mock)":
      return t("officerOps.incidentStatusVerification");
    case "Closed (Mock)":
      return t("officerOps.incidentStatusClosed");
  }
}

export function incidentStatusStyle(status: IncidentStatus): string {
  switch (status) {
    case "Suggested (Illustrative)":
    case "Awaiting Verification (Mock)":
      return "bg-warning-soft text-warning-text ring-warning-ring";
    case "Under Coordination (Mock)":
      return "bg-info-soft text-info-text ring-info-ring";
    case "Closed (Mock)":
      return "bg-accent-soft text-accent-text ring-accent-ring";
  }
}

export function translateVerificationOutcome(outcome: VerificationOutcome, t: Translator): string {
  switch (outcome) {
    case "Verified by citizen":
      return t("officerOps.verifStateVerified");
    case "Disputed by citizen":
      return t("officerOps.verifStateDisputed");
    case "Awaiting response":
      return t("officerOps.verifStateAwaiting");
    case "Requires officer review":
      return t("officerOps.verifStateReview");
  }
}

export function verificationOutcomeStyle(outcome: VerificationOutcome): string {
  switch (outcome) {
    case "Verified by citizen":
      return "bg-accent-soft text-accent-text ring-accent-ring";
    case "Disputed by citizen":
      return "bg-danger-soft text-danger-text ring-danger-ring";
    case "Awaiting response":
      return "bg-info-soft text-info-text ring-info-ring";
    case "Requires officer review":
      return "bg-warning-soft text-warning-text ring-warning-ring";
  }
}

export function translateCitizenResponse(state: CitizenResponseState, t: Translator): string {
  switch (state) {
    case "Responded – Confirmed":
      return t("officerOps.respConfirmed");
    case "Responded – Disputed":
      return t("officerOps.respDisputed");
    case "No response yet":
      return t("officerOps.respNone");
    case "Flagged for review":
      return t("officerOps.respFlagged");
  }
}

export function translateRequiredAction(
  action: VerificationQueueItem["requiredAction"],
  t: Translator,
): string {
  switch (action) {
    case "Monitor awaiting response":
      return t("officerOps.reqMonitor");
    case "Review citizen dispute":
      return t("officerOps.reqDispute");
    case "Complete officer review":
      return t("officerOps.reqReview");
    case "Ready for final closure preview":
      return t("officerOps.reqClosure");
  }
}

export function translateSlaState(state: SlaRiskState, t: Translator): string {
  switch (state) {
    case "Overdue":
      return t("officerOps.slaStateOverdue");
    case "At Risk":
      return t("officerOps.slaStateAtRisk");
    case "On Track":
      return t("officerOps.slaStateOnTrack");
    case "Closed":
      return t("officerOps.slaStateClosed");
  }
}

export function slaStateStyle(state: SlaRiskState): string {
  switch (state) {
    case "Overdue":
      return "bg-danger-soft text-danger-text ring-danger-ring";
    case "At Risk":
      return "bg-warning-soft text-warning-text ring-warning-ring";
    case "On Track":
      return "bg-info-soft text-info-text ring-info-ring";
    case "Closed":
      return "bg-accent-soft text-accent-text ring-accent-ring";
  }
}

export function translateEscalation(level: EscalationLevel, t: Translator): string {
  switch (level) {
    case "Level 2 – Escalation Preview":
      return t("officerOps.escLevel2");
    case "Level 1 – Supervisor Preview":
      return t("officerOps.escLevel1");
    case "None":
      return t("officerOps.escNone");
  }
}

export function translateAuditEventType(type: AuditEventType, t: Translator): string {
  switch (type) {
    case "CREATION":
      return t("officerOps.auditTypeCreation");
    case "ASSIGNMENT":
      return t("officerOps.auditTypeAssignment");
    case "OFFICER_REVIEW":
      return t("officerOps.auditTypeOfficerReview");
    case "STATUS_CHANGE":
      return t("officerOps.auditTypeStatusChange");
    case "INCIDENT_SUGGESTION":
      return t("officerOps.auditTypeIncidentSuggestion");
    case "RESOLUTION_SUBMITTED":
      return t("officerOps.auditTypeResolutionSubmitted");
    case "CITIZEN_FEEDBACK":
      return t("officerOps.auditTypeCitizenFeedback");
    case "REVIEW_OUTCOME":
      return t("officerOps.auditTypeReviewOutcome");
  }
}
