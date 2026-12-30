import { complaintDetails } from "./dashboard";
import type { NavItem } from "@/types/dashboard";
import type {
  AuditTimelineRecord,
  DepartmentPerformanceRow,
  EscalationLevel,
  OfficerAlertItem,
  OfficerGrievanceItem,
  OfficerIncidentItem,
  OfficerProfile,
  OfficerWorkflowStatus,
  ResolutionHistoryItem,
  SlaRecordItem,
  SlaRiskState,
  TrendPoint,
  VerificationQueueItem,
} from "@/types/officer";

/**
 * Deterministic mock reference date used for SLA remaining-time and time-period filters
 * so SSR and client renders always stay consistent without hydration mismatches.
 */
export const MOCK_REFERENCE_DATE_ISO = "2026-12-29";
const MOCK_REF_MS = Date.parse(`${MOCK_REFERENCE_DATE_ISO}T18:00:00Z`);

/** Illustrative SLA target hours by priority (prototype rules — not real automation). */
export const ILLUSTRATIVE_SLA_HOURS: Record<OfficerGrievanceItem["priority"], number> = {
  Critical: 24,
  High: 72,
  Medium: 168, // 7 days
  Low: 336, // 14 days
};

/**
 * Officer Portal frontend prototype mock dataset.
 * Completely illustrative — no backend, auth, real assignments, or live AI detection.
 */

export const officerProfile: OfficerProfile = {
  displayLabel: "Officer Desk (Mock)",
  roleLabel: "Operations Preview · No Auth",
  departmentScope: "Sample Municipal Operations (Mock)",
  initials: "OD",
};

export const officerNavItems: NavItem[] = [
  { key: "overview", label: "Overview", href: "/officer" },
  { key: "assignedGrievances", label: "Grievances", href: "/officer/grievances" },
  { key: "incidents", label: "Incident Intelligence", href: "/officer/incidents" },
  { key: "assistant", label: "AI Assistant", href: "/officer/assistant" },
  { key: "hotspots", label: "Geographic Hotspots", href: "/officer/hotspots" },
  { key: "departments", label: "Department Performance", href: "/officer/departments" },
  { key: "sla", label: "SLA & Escalations", href: "/officer/sla" },
  { key: "verification", label: "Resolution Verification", href: "/officer/verification" },
  { key: "audit", label: "Audit Timeline", href: "/officer/audit" },
  { key: "policies", label: "Policy Versions", href: "/officer/policies" },
  { key: "notifications", label: "Notifications", href: "/officer/notifications" },
  { key: "settings", label: "Settings", href: "/officer/settings" },
];

function mapBaseWorkflowStatus(status: OfficerGrievanceItem["status"]): OfficerWorkflowStatus {
  if (status === "Pending") return "Submitted";
  if (status === "In Progress") return "In Progress";
  if (status === "Resolved") return "Resolved";
  return "Rejected";
}

const mappedCitizenRecords: OfficerGrievanceItem[] = complaintDetails.map((item) => ({
  id: item.id,
  title: item.title,
  description: item.description,
  category: item.category,
  department: item.department,
  ward: item.ward,
  location: item.location,
  landmark: item.landmark,
  submittedOn: item.submittedOn,
  updatedOn: item.updatedOn,
  dueDate:
    item.id === "NXC-2026-1027"
      ? "2026-12-26"
      : item.status === "Pending"
        ? "2026-12-31"
        : undefined,
  isOverdue: item.id === "NXC-2026-1027",
  status: item.status,
  workflowStatus: mapBaseWorkflowStatus(item.status),
  priority: item.priority,
  assignmentPreviewLabel:
    item.status === "Pending"
      ? "Unassigned (simulated queue)"
      : "No real officer assigned (illustrative department view)",
  citizenDetailsNote:
    "Submitted via prototype citizen intake channel. Personal contact details are intentionally omitted (mock data).",
  relatedIds:
    item.id === "NXC-2026-1027" ? ["NXC-2026-1051"] : item.relatedIds,
  incidentRef: item.id === "NXC-2026-1027" ? "INC-DEMO-022" : item.incidentRef,
  resolutionNotesDraft:
    item.status === "In Progress"
      ? [
          "Sample internal note: field inspection scheduling is simulated locally (not connected to a backend).",
        ]
      : item.status === "Resolved"
        ? [
            "Sample internal note: marked resolved in static demo dataset only.",
          ]
        : [],
  resolutionSummary:
    item.id === "NXC-2026-1033"
      ? "Sample entry: feeder relay and dusk-to-dawn switch replacement recorded in mock data."
      : item.id === "NXC-2026-1019"
        ? "Sample entry: wooden bench slats and fence section repair logged in mock data."
        : item.id === "NXC-2026-1012"
          ? "Sample entry: redirected in mock dataset as outside departmental jurisdiction."
          : undefined,
  resolvedOn:
    item.status === "Resolved" || item.status === "Rejected" ? item.updatedOn : undefined,
  verificationSubmittedOn: item.status === "Resolved" ? item.updatedOn : undefined,
  citizenResponseStatus: item.status === "Resolved" ? "No response yet" : undefined,
  verificationOutcome: item.status === "Resolved" ? "Awaiting response" : undefined,
  verificationStatusLabel: item.verificationNote,
  evidence: item.evidence,
  timeline: item.timeline,
  coordinates: item.coordinates,
}));

// Officer-only supplemental illustrative records (kept separate from Citizen Portal counts).
const supplementalOfficerRecords: OfficerGrievanceItem[] = [
  {
    id: "NXC-2026-1051",
    title: "Collapsed roadside storm-drain cover near market crossing",
    description:
      "A concrete slab over the roadside drainage channel cracked and shifted inward, creating an open hazard for pedestrians and market delivery carts.",
    category: "Public Safety",
    department: "Sanitation & Waste Management (Mock)",
    ward: "Ward 5 – Shivaji Nagar",
    location: "Market Annex Crossing, Drain Channel East",
    landmark: "Next to bus stop pole #5A",
    submittedOn: "2026-12-20",
    updatedOn: "2026-12-27",
    dueDate: "2026-12-24",
    isOverdue: true,
    status: "In Progress",
    workflowStatus: "In Progress",
    priority: "Critical",
    assignmentPreviewLabel: "No real officer assigned (illustrative critical queue)",
    citizenDetailsNote:
      "Illustrative officer-side record. No citizen PII or real authentication is stored.",
    relatedIds: ["NXC-2026-1027"],
    incidentRef: "INC-DEMO-022",
    resolutionNotesDraft: [
      "Mock note: temporary barricade requested in sample workflow; slab replacement pending.",
    ],
    verificationStatusLabel: "Verification has not occurred yet (case still active).",
    evidence: [
      {
        id: "EV-O1",
        fileName: "drain-cover-hazard-sample.jpg",
        kind: "Photo",
        sizeLabel: "1.9 MB (placeholder)",
        note: "Illustrative evidence slot — photos are not automatic proof of resolution.",
      },
    ],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Submitted",
        description: "Individual ticket NXC-2026-1051 created (illustrative mock record).",
        date: "2026-12-20",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Under Review",
        description: "Flagged as Critical priority in sample triage queue.",
        date: "2026-12-20",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Department Action",
        label: "In Progress (Mock)",
        description: "Simulated coordination with drainage & sanitation crew.",
        date: "2026-12-22",
        state: "current",
      },
    ],
    coordinates: { lat: 19.0799, lng: 72.8686 },
  },
  {
    id: "NXC-2026-1049",
    title: "Uneven cold-mix patch resurfacing near Station Road approach",
    description:
      "Temporary road patch applied earlier washed out along the gutter seam, leaving loose gravel and standing water.",
    category: "Roads & Infrastructure",
    department: "Public Works Department (Mock)",
    ward: "Ward 9 – Station Road",
    location: "Station Road Approach, West Lane",
    landmark: "Opposite Ticket Counter Gate 2",
    submittedOn: "2026-12-18",
    updatedOn: "2026-12-26",
    status: "In Progress",
    workflowStatus: "Awaiting Verification",
    priority: "High",
    assignmentPreviewLabel: "No real officer assigned (illustrative dispute preview)",
    citizenDetailsNote:
      "Illustrative disputed verification example. Kept individually disputed even if related to other road tickets.",
    relatedIds: [],
    resolutionNotesDraft: [
      "Mock note: patch work marked complete for citizen check on 25 Dec (sample data).",
    ],
    resolutionSummary: "Cold-mix asphalt patch applied and compacted (mock submission).",
    verificationSubmittedOn: "2026-12-25",
    citizenResponseStatus: "Responded – Disputed",
    verificationOutcome: "Disputed by citizen",
    verificationStatusLabel:
      "Illustrative dispute: sample state indicates citizen reported loose gravel remained. Officer review required.",
    evidence: [
      {
        id: "EV-O2",
        fileName: "patch-work-photo-sample.jpg",
        kind: "Photo",
        sizeLabel: "1.2 MB (placeholder)",
        note: "Evidence photograph only — never treated as automatic proof of resolution.",
      },
    ],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Submitted",
        description: "Ticket NXC-2026-1049 created (mock).",
        date: "2026-12-18",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Department Action",
        label: "Submitted for Verification (Mock)",
        description: "Department preview note logged work for citizen check.",
        date: "2026-12-25",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Verification",
        label: "Disputed – Requires Officer Review (Mock)",
        description: "Individual grievance remains disputed and cannot auto-close.",
        date: "2026-12-26",
        state: "rejected",
      },
    ],
    coordinates: { lat: 19.0658, lng: 72.8805 },
  },
  {
    id: "NXC-2026-1044",
    title: "Clogged side gully grating collecting rainwater in Civil Lines",
    description:
      "Fallen leaves and silt blocked the roadside gully grating along the north lane, causing slow drainage.",
    category: "Sanitation",
    department: "Sanitation & Waste Management (Mock)",
    ward: "Ward 3 – Civil Lines",
    location: "Civil Lines North Lane, Block C",
    submittedOn: "2026-12-16",
    updatedOn: "2026-12-24",
    status: "In Progress",
    workflowStatus: "Awaiting Verification",
    priority: "Medium",
    assignmentPreviewLabel: "No real officer assigned (illustrative verification queue)",
    citizenDetailsNote:
      "Illustrative example showing that 'no citizen response' is never interpreted as confirmed verification.",
    relatedIds: [],
    resolutionNotesDraft: ["Mock note: desilting team cleared grating (sample data)."],
    resolutionSummary: "Gully grating cleared and flushed (sample verification submission).",
    verificationSubmittedOn: "2026-12-24",
    citizenResponseStatus: "No response yet",
    verificationOutcome: "Awaiting response",
    verificationStatusLabel:
      "No response received yet. Silence is never treated as verified resolution.",
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Submitted",
        description: "Ticket NXC-2026-1044 created (mock).",
        date: "2026-12-16",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Department Action",
        label: "Desilting Logged (Mock)",
        description: "Submitted for citizen verification.",
        date: "2026-12-24",
        state: "current",
      },
    ],
    coordinates: { lat: 19.0852, lng: 72.8732 },
  },
  {
    id: "NXC-2026-1036",
    title: "Flickering junction floodlight on MG Road service lane",
    description:
      "Overhead floodlight pole near the service-lane turn cycled on and off rapidly after sunset.",
    category: "Electricity",
    department: "Electrical Maintenance (Mock)",
    ward: "Ward 14 – MG Road",
    location: "MG Road Service Lane, Pole #9",
    submittedOn: "2026-12-14",
    updatedOn: "2026-12-22",
    status: "In Progress",
    workflowStatus: "Awaiting Verification",
    priority: "High",
    assignmentPreviewLabel: "No real officer assigned (illustrative ready-for-closure preview)",
    citizenDetailsNote:
      "Illustrative example marked 'Verified by citizen' in static mock data to demonstrate final closure gating.",
    relatedIds: [],
    resolutionNotesDraft: ["Mock note: ballast and connector replaced (sample entry)."],
    resolutionSummary: "Ballast assembly replaced and checked after dusk (mock record).",
    verificationSubmittedOn: "2026-12-21",
    citizenResponseStatus: "Responded – Confirmed",
    verificationOutcome: "Verified by citizen",
    verificationStatusLabel:
      "Illustrative mock record labeled 'Verified by citizen' — ready for final closure preview.",
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Submitted",
        description: "Ticket NXC-2026-1036 created (mock).",
        date: "2026-12-14",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Department Action",
        label: "Submitted for Verification (Mock)",
        description: "Repair summary shared for verification.",
        date: "2026-12-21",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Verification",
        label: "Verified (Mock Example)",
        description: "Sample state represents citizen confirmation — no real citizen response received.",
        date: "2026-12-22",
        state: "completed",
      },
    ],
    coordinates: { lat: 19.0697, lng: 72.8716 },
  },
];

export const officerGrievances: OfficerGrievanceItem[] = [
  ...supplementalOfficerRecords,
  ...mappedCitizenRecords,
];

export function getOfficerGrievanceById(id: string): OfficerGrievanceItem | undefined {
  return officerGrievances.find((item) => item.id.toLowerCase() === id.trim().toLowerCase());
}

export const OFFICER_DEPARTMENTS = Array.from(
  new Set(officerGrievances.map((item) => item.department)),
);

export const officerIncidents: OfficerIncidentItem[] = [
  {
    id: "INC-DEMO-014",
    title: "Sector 12 Junction Road Surface & Drainage",
    summary:
      "Two separate road-surface and shoulder waterlogging complaints located near the same Sector 12 turning lane. Surfaced together for coordinated inspection while preserving each ticket ID separately.",
    category: "Roads & Infrastructure",
    ward: "Ward 12 – Sector 12",
    locationLabel: "Sector 12 Main Junction & South Shoulder",
    coordinates: { lat: 19.0757, lng: 72.878 },
    priority: "High",
    status: "Suggested (Illustrative)",
    suggestedDepartment: "Public Works Department (Mock)",
    relatedGrievanceIds: ["NXC-2026-1048", "NXC-2026-1045"],
    impactSummary:
      "Affects turning-lane traffic flow, two-wheeler safety during evening hours, and roadside bus-shelter access.",
    coordinationActions: [
      "Schedule joint surface and shoulder drainage inspection at the junction.",
      "Track repair progress independently on NXC-2026-1048 and NXC-2026-1045.",
      "Request citizen outcome verification separately for each affected ticket.",
    ],
    relationshipSource: "Illustrative suggestion (mock – not real AI)",
    detectedOn: "2026-12-28",
  },
  {
    id: "INC-DEMO-019",
    title: "Ward 7 Morning Water Pressure Drop",
    summary:
      "Adjacent streets behind the Ward 7 overhead tank report sharply lower morning drinking water pressure. Illustrates how shared pipeline coordination can reduce duplicate field visits.",
    category: "Water Supply",
    ward: "Ward 7 – Lakeview",
    locationLabel: "Lakeview Residential Area & East Street",
    coordinates: { lat: 19.0828, lng: 72.8854 },
    priority: "High",
    status: "Under Coordination (Mock)",
    suggestedDepartment: "Water Supply & Drainage (Mock)",
    relatedGrievanceIds: ["NXC-2026-1041", "NXC-2026-1039"],
    impactSummary:
      "Impacts morning household supply duration across multiple lanes and upper-floor residences.",
    coordinationActions: [
      "Inspect distribution valve schedule serving lanes 4–6 and East Street.",
      "Keep individual citizen timelines updated on both ticket IDs.",
    ],
    relationshipSource: "Illustrative suggestion (mock – not real AI)",
    detectedOn: "2026-12-24",
  },
  {
    id: "INC-DEMO-022",
    title: "Shivaji Nagar Drainage & Waste Corridor",
    summary:
      "Overflowing waste collection and a collapsed roadside drain cover reported within the same Ward 5 market corridor. Reviewing together highlights combined public-safety risk without merging reports.",
    category: "Public Safety",
    ward: "Ward 5 – Shivaji Nagar",
    locationLabel: "Shivaji Nagar Lane 2 & Market Annex Crossing",
    coordinates: { lat: 19.0797, lng: 72.8683 },
    priority: "Critical",
    status: "Under Coordination (Mock)",
    suggestedDepartment: "Sanitation & Waste Management (Mock)",
    relatedGrievanceIds: ["NXC-2026-1051", "NXC-2026-1027"],
    impactSummary:
      "Creates pedestrian obstruction, sanitation spillover, and acute open-drain hazard near the market entrance.",
    coordinationActions: [
      "Prioritize temporary barricade and slab replacement under NXC-2026-1051.",
      "Coordinate pickup route restoration separately for NXC-2026-1027.",
      "Require individual post-repair checks before closing either ticket.",
    ],
    relationshipSource: "Illustrative suggestion (mock – not real AI)",
    detectedOn: "2026-12-22",
  },
];

export function getOfficerIncidentById(id: string): OfficerIncidentItem | undefined {
  return officerIncidents.find((item) => item.id.toLowerCase() === id.trim().toLowerCase());
}

export const officerVerificationQueue: VerificationQueueItem[] = [
  {
    grievanceId: "NXC-2026-1049",
    title: "Uneven cold-mix patch resurfacing near Station Road approach",
    ward: "Ward 9 – Station Road",
    department: "Public Works Department (Mock)",
    resolutionSummary: "Cold-mix asphalt patch applied and compacted (mock submission).",
    submittedForVerificationOn: "2026-12-25",
    citizenResponseStatus: "Responded – Disputed",
    outcome: "Disputed by citizen",
    requiredAction: "Review citizen dispute",
    hasEvidence: true,
    note: "Illustrative disputed record. Remains individually disputed until officer follow-up.",
  },
  {
    grievanceId: "NXC-2026-1044",
    title: "Clogged side gully grating collecting rainwater in Civil Lines",
    ward: "Ward 3 – Civil Lines",
    department: "Sanitation & Waste Management (Mock)",
    resolutionSummary: "Gully grating cleared and flushed (sample verification submission).",
    submittedForVerificationOn: "2026-12-24",
    citizenResponseStatus: "No response yet",
    outcome: "Awaiting response",
    requiredAction: "Monitor awaiting response",
    hasEvidence: false,
    note: "No response is never treated as verified resolution.",
  },
  {
    grievanceId: "NXC-2026-1033",
    title: "Streetlights not working on MG Road",
    ward: "Ward 14 – MG Road",
    department: "Electrical Maintenance (Mock)",
    resolutionSummary:
      "Sample entry: feeder relay and dusk-to-dawn switch replacement recorded in mock data.",
    submittedForVerificationOn: "2026-12-23",
    citizenResponseStatus: "Flagged for review",
    outcome: "Requires officer review",
    requiredAction: "Complete officer review",
    hasEvidence: false,
    note: "Marked Resolved in static sample data without recorded citizen confirmation.",
  },
  {
    grievanceId: "NXC-2026-1036",
    title: "Flickering junction floodlight on MG Road service lane",
    ward: "Ward 14 – MG Road",
    department: "Electrical Maintenance (Mock)",
    resolutionSummary: "Ballast assembly replaced and checked after dusk (mock record).",
    submittedForVerificationOn: "2026-12-21",
    citizenResponseStatus: "Responded – Confirmed",
    outcome: "Verified by citizen",
    requiredAction: "Ready for final closure preview",
    hasEvidence: false,
    note: "Mock confirmed example showing when final closure preview unlocks.",
  },
];

function computeSlaDeadline(item: OfficerGrievanceItem): {
  deadlineDate: string;
  slaHoursTarget: number;
  remainingHours: number;
  riskState: SlaRiskState;
  escalationStatus: EscalationLevel;
} {
  const slaHoursTarget = ILLUSTRATIVE_SLA_HOURS[item.priority];
  const submittedMs = Date.parse(`${item.submittedOn}T09:00:00Z`);
  const deadlineMs = item.dueDate
    ? Date.parse(`${item.dueDate}T18:00:00Z`)
    : submittedMs + slaHoursTarget * 3600_000;
  const deadlineDate = new Date(deadlineMs).toISOString().slice(0, 10);

  if (item.workflowStatus === "Resolved" || item.workflowStatus === "Rejected") {
    return {
      deadlineDate,
      slaHoursTarget,
      remainingHours: 0,
      riskState: "Closed",
      escalationStatus: "None",
    };
  }

  const remainingHours = Math.round((deadlineMs - MOCK_REF_MS) / 3600_000);
  if (remainingHours < 0) {
    return {
      deadlineDate,
      slaHoursTarget,
      remainingHours,
      riskState: "Overdue",
      escalationStatus:
        item.priority === "Critical" || item.priority === "High"
          ? "Level 2 – Escalation Preview"
          : "Level 1 – Supervisor Preview",
    };
  }
  if (remainingHours <= 48 || item.verificationOutcome === "Disputed by citizen") {
    return {
      deadlineDate,
      slaHoursTarget,
      remainingHours,
      riskState: "At Risk",
      escalationStatus: "Level 1 – Supervisor Preview",
    };
  }
  return {
    deadlineDate,
    slaHoursTarget,
    remainingHours,
    riskState: "On Track",
    escalationStatus: "None",
  };
}

export const officerSlaRecords: SlaRecordItem[] = officerGrievances
  .map((item) => {
    const sla = computeSlaDeadline(item);
    return {
      grievanceId: item.id,
      title: item.title,
      priority: item.priority,
      department: item.department,
      ward: item.ward,
      workflowStatus: item.workflowStatus,
      submittedOn: item.submittedOn,
      ...sla,
    };
  })
  .sort((a, b) => {
    const rank: Record<SlaRiskState, number> = { Overdue: 0, "At Risk": 1, "On Track": 2, Closed: 3 };
    if (rank[a.riskState] !== rank[b.riskState]) return rank[a.riskState] - rank[b.riskState];
    return a.remainingHours - b.remainingHours;
  });

const MOCK_DEPT_TRENDS: Record<string, string> = {
  "Public Works Department (Mock)": "Steady (illustrative)",
  "Water Supply & Drainage (Mock)": "Monitoring (illustrative)",
  "Electrical Maintenance (Mock)": "Improving (illustrative)",
  "Sanitation & Waste Management (Mock)": "Needs attention (illustrative)",
  "Parks & Horticulture (Mock)": "Steady (illustrative)",
  "Traffic & Enforcement (Mock)": "Low volume (illustrative)",
};

export const officerDepartmentPerformance: DepartmentPerformanceRow[] = OFFICER_DEPARTMENTS.map(
  (department) => {
    const rows = officerGrievances.filter((g) => g.department === department);
    const assigned = rows.length;
    const pending = rows.filter(
      (g) => g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review",
    ).length;
    const inProgress = rows.filter(
      (g) =>
        g.workflowStatus === "Assigned" ||
        g.workflowStatus === "In Progress" ||
        g.workflowStatus === "Awaiting Verification",
    ).length;
    const resolved = rows.filter((g) => g.workflowStatus === "Resolved").length;
    const rejected = rows.filter((g) => g.workflowStatus === "Rejected").length;
    const overdue = officerSlaRecords.filter(
      (s) => s.department === department && s.riskState === "Overdue",
    ).length;
    const resolutionRatePercent = assigned > 0 ? Math.round((resolved / assigned) * 100) : 0;

    return {
      department,
      assigned,
      pending,
      inProgress,
      resolved,
      rejected,
      overdue,
      resolutionRatePercent,
      trendDeltaLabel: MOCK_DEPT_TRENDS[department] ?? "Illustrative",
    };
  },
);

export const officerAuditEvents: AuditTimelineRecord[] = [
  {
    id: "AUD-101",
    eventType: "INCIDENT_SUGGESTION",
    timestampIso: "2026-12-28T11:20Z",
    incidentId: "INC-DEMO-014",
    grievanceId: "NXC-2026-1048",
    actorLabel: "Intelligence Suggestion (Mock – Not Real AI)",
    title: "Suggested shared incident link for Sector 12 junction",
    summary:
      "Illustrative grouping surfaced NXC-2026-1048 and NXC-2026-1045 under INC-DEMO-014 without merging ticket IDs.",
  },
  {
    id: "AUD-102",
    eventType: "STATUS_CHANGE",
    timestampIso: "2026-12-28T09:45Z",
    grievanceId: "NXC-2026-1048",
    actorLabel: "Department Desk (Mock)",
    title: "Workflow state updated to In Progress (mock)",
    summary: "Simulated status update recorded for prototype timeline preview.",
  },
  {
    id: "AUD-103",
    eventType: "CREATION",
    timestampIso: "2026-12-27T08:15Z",
    grievanceId: "NXC-2026-1048",
    actorLabel: "Citizen Intake (Mock)",
    title: "Individual grievance submitted",
    summary: "Mock complaint NXC-2026-1048 created under Roads & Infrastructure.",
  },
  {
    id: "AUD-104",
    eventType: "CITIZEN_FEEDBACK",
    timestampIso: "2026-12-26T16:10Z",
    grievanceId: "NXC-2026-1049",
    actorLabel: "Citizen Verification (Mock Example)",
    title: "Resolution marked disputed (illustrative)",
    summary:
      "Sample feedback flagged loose gravel remaining; grievance stays individually disputed pending officer review.",
  },
  {
    id: "AUD-105",
    eventType: "RESOLUTION_SUBMITTED",
    timestampIso: "2026-12-25T14:30Z",
    grievanceId: "NXC-2026-1049",
    actorLabel: "Department Desk (Mock)",
    title: "Resolution summary submitted for verification",
    summary: "Cold-mix asphalt patch note posted for citizen confirmation check (mock).",
  },
  {
    id: "AUD-106",
    eventType: "OFFICER_REVIEW",
    timestampIso: "2026-12-24T13:05Z",
    grievanceId: "NXC-2026-1044",
    actorLabel: "Department Desk (Mock)",
    title: "Verification submission awaited (no response yet)",
    summary: "Gully desilting sent for verification; no response is not treated as verified.",
  },
  {
    id: "AUD-107",
    eventType: "REVIEW_OUTCOME",
    timestampIso: "2026-12-22T17:40Z",
    grievanceId: "NXC-2026-1036",
    actorLabel: "Officer Review Preview (Mock)",
    title: "Illustrative verification check logged",
    summary: "Sample verified outcome flagged ready for final closure preview only.",
  },
  {
    id: "AUD-108",
    eventType: "ASSIGNMENT",
    timestampIso: "2026-12-20T12:15Z",
    grievanceId: "NXC-2026-1051",
    incidentId: "INC-DEMO-022",
    actorLabel: "Triage Desk (Mock)",
    title: "Routed to Sanitation & Waste Management queue (mock)",
    summary: "Critical storm-drain cover case flagged for priority attention — no real officer assigned.",
  },
  {
    id: "AUD-109",
    eventType: "CREATION",
    timestampIso: "2026-12-20T09:05Z",
    grievanceId: "NXC-2026-1051",
    actorLabel: "Citizen Intake (Mock)",
    title: "Critical safety grievance logged (mock)",
    summary: "Individual record NXC-2026-1051 created under Public Safety.",
  },
  {
    id: "AUD-110",
    eventType: "RESOLUTION_SUBMITTED",
    timestampIso: "2026-12-19T15:00Z",
    grievanceId: "NXC-2026-1019",
    actorLabel: "Parks & Horticulture Desk (Mock)",
    title: "Maintenance completion recorded (mock)",
    summary: "Bench slats and fencing repair logged in static demo data.",
  },
];

export const officerResolutionHistory: ResolutionHistoryItem[] = [
  {
    id: "NXC-2026-1033",
    title: "Streetlights not working on MG Road",
    category: "Electricity",
    department: "Electrical Maintenance (Mock)",
    resolutionSummary:
      "Sample entry: feeder relay and dusk-to-dawn switch replacement recorded in mock data.",
    resolutionDate: "2026-12-23",
    verificationOutcome: "Requires officer review",
    finalStatus: "Resolved",
  },
  {
    id: "NXC-2026-1019",
    title: "Broken benches and fencing at Central Park",
    category: "Parks & Environment",
    department: "Parks & Horticulture (Mock)",
    resolutionSummary: "Sample entry: wooden bench slats and fence section repair logged.",
    resolutionDate: "2026-12-19",
    verificationOutcome: "Awaiting response",
    finalStatus: "Resolved",
  },
  {
    id: "NXC-2026-1012",
    title: "Unauthorised parking blocking footpath",
    category: "Public Safety",
    department: "Traffic & Enforcement (Mock)",
    resolutionSummary: "Sample entry: redirected as outside departmental jurisdiction.",
    resolutionDate: "2026-12-11",
    verificationOutcome: "Requires officer review",
    finalStatus: "Rejected",
  },
];

export const officerAlerts: OfficerAlertItem[] = [
  {
    id: "ALT-1",
    kind: "critical",
    title: "Critical safety case active (mock)",
    grievanceId: "NXC-2026-1051",
    date: "2026-12-27",
  },
  {
    id: "ALT-2",
    kind: "disputed",
    title: "Disputed verification requires review (mock)",
    grievanceId: "NXC-2026-1049",
    date: "2026-12-26",
  },
  {
    id: "ALT-3",
    kind: "overdue",
    title: "Sample target date passed (mock)",
    grievanceId: "NXC-2026-1027",
    date: "2026-12-26",
  },
  {
    id: "ALT-4",
    kind: "review",
    title: "Awaiting initial review (mock)",
    grievanceId: "NXC-2026-1045",
    date: "2026-12-25",
  },
];

// Clearly illustrative 6-month series for Reports & Analytics (not real operational metrics).
export const illustrativeTrendData: TrendPoint[] = [
  { label: "Jul", submitted: 14, resolved: 9 },
  { label: "Aug", submitted: 18, resolved: 13 },
  { label: "Sep", submitted: 16, resolved: 12 },
  { label: "Oct", submitted: 22, resolved: 16 },
  { label: "Nov", submitted: 19, resolved: 15 },
  { label: "Dec", submitted: 12, resolved: 6 },
];
