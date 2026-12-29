import type {
  Citizen,
  Complaint,
  ComplaintCategory,
  ComplaintDetail,
  IncidentSuggestionGroup,
  NavItem,
  NotificationItem,
  QuickAction,
  StatItem,
} from "@/types/dashboard";

/**
 * Illustrative mock data for frontend UI prototyping only.
 * No API, database, authentication, upload, or AI service is connected.
 */

export const COMPLAINT_CATEGORIES: readonly ComplaintCategory[] = [
  "Roads & Infrastructure",
  "Water Supply",
  "Sanitation",
  "Electricity",
  "Public Safety",
  "Parks & Environment",
] as const;

export const WARD_OPTIONS = [
  "Ward 3 – Civil Lines",
  "Ward 5 – Shivaji Nagar",
  "Ward 7 – Lakeview",
  "Ward 9 – Station Road",
  "Ward 12 – Sector 12",
  "Ward 14 – MG Road",
] as const;

export const citizen: Citizen = {
  name: "Aarav Sharma",
  citizenId: "CIT-20481",
  initials: "AS",
  unreadNotifications: 3,
  email: "aarav.sharma@example.org",
  phone: "+91 98000 00000",
  ward: "Ward 12 – Sector 12",
  address: "Block B, Sample Civic Layout (Demo Address)",
  joinedOn: "2026-08-14",
  isMockVerified: true,
};

export const complaintDetails: ComplaintDetail[] = [
  {
    id: "NXC-2026-1048",
    title: "Large pothole near Sector 12 main junction",
    description:
      "A wide, water-filled pothole has formed directly in the left turning lane near Sector 12 main junction, causing traffic slowdowns and posing a hazard for two-wheelers during evening hours.",
    category: "Roads & Infrastructure",
    priority: "High",
    ward: "Ward 12 – Sector 12",
    location: "Sector 12 Main Junction, Turning Lane",
    landmark: "Opposite Community Health Centre gate",
    department: "Public Works Department (Mock)",
    submittedOn: "2026-12-27",
    updatedOn: "2026-12-28",
    status: "In Progress",
    relatedIds: ["NXC-2026-1045"],
    incidentRef: "INC-DEMO-014",
    evidence: [
      {
        id: "EV-01",
        fileName: "junction-surface-photo-sample.jpg",
        kind: "Photo",
        sizeLabel: "1.4 MB (placeholder)",
        note: "Illustrative attachment slot — no real file stored.",
      },
    ],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1048 created (mock record).",
        date: "2026-12-27",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Initial Review",
        description: "Categorized under Roads & Infrastructure in this prototype.",
        date: "2026-12-27",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check (Illustrative)",
        description: "Shown alongside NXC-2026-1045 for prototype grouping review; ticket ID remains separate.",
        date: "2026-12-28",
        state: "completed",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Department Coordination",
        description: "Simulated 'In Progress' stage awaiting field patch scheduling.",
        date: "2026-12-28",
        state: "current",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Outcome Verification",
        description: "Not started yet. Verification occurs only after resolution work is reported.",
        state: "upcoming",
      },
    ],
    verificationNote: "Verification has not occurred yet (mock record still in progress).",
    coordinates: { lat: 19.076, lng: 72.8777 },
  },
  {
    id: "NXC-2026-1045",
    title: "Uneven road shoulder causing waterlogging at Sector 12 crossing",
    description:
      "Rain and wash water collect along the road shoulder 30 meters south of the Sector 12 main junction, weakening the asphalt edge and pushing commuters into the center lane.",
    category: "Roads & Infrastructure",
    priority: "Medium",
    ward: "Ward 12 – Sector 12",
    location: "Sector 12 Crossing, South Shoulder",
    landmark: "Near bus shelter #12B",
    department: "Public Works Department (Mock)",
    submittedOn: "2026-12-25",
    updatedOn: "2026-12-26",
    status: "Pending",
    relatedIds: ["NXC-2026-1048"],
    incidentRef: "INC-DEMO-014",
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1045 created (mock record).",
        date: "2026-12-25",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Awaiting Initial Triage",
        description: "Pending departmental review in this prototype.",
        state: "current",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check (Illustrative)",
        description: "Potential proximity match with NXC-2026-1048 — never silently merged.",
        state: "upcoming",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Department Coordination",
        description: "Awaiting scheduling.",
        state: "upcoming",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Outcome Verification",
        description: "Pending resolution.",
        state: "upcoming",
      },
    ],
    verificationNote: "Verification has not occurred yet.",
    coordinates: { lat: 19.0754, lng: 72.8783 },
  },
  {
    id: "NXC-2026-1041",
    title: "Irregular drinking water supply in Ward 7",
    description:
      "Morning water supply pressure dropped sharply for three consecutive days across lanes 4 to 6 in Ward 7, with residents receiving water for under 20 minutes.",
    category: "Water Supply",
    priority: "High",
    ward: "Ward 7 – Lakeview",
    location: "Lanes 4–6, Lakeview Residential Area",
    landmark: "Behind Ward 7 Overhead Tank",
    department: "Water Supply & Drainage (Mock)",
    submittedOn: "2026-12-24",
    updatedOn: "2026-12-24",
    status: "Pending",
    relatedIds: ["NXC-2026-1039"],
    incidentRef: "INC-DEMO-019",
    evidence: [
      {
        id: "EV-02",
        fileName: "ward7-supply-log-sample.pdf",
        kind: "Document",
        sizeLabel: "240 KB (placeholder)",
        note: "Illustrative schedule note — no real upload.",
      },
    ],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1041 created (mock record).",
        date: "2026-12-24",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Awaiting Valve Inspection Review",
        description: "Currently pending review in mock workflow.",
        state: "current",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check (Illustrative)",
        description: "Listed beside NXC-2026-1039 as a sample common-area cluster.",
        state: "upcoming",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Department Coordination",
        description: "Awaiting assignment.",
        state: "upcoming",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Outcome Verification",
        description: "Not started yet.",
        state: "upcoming",
      },
    ],
    verificationNote: "Verification has not occurred yet.",
    coordinates: { lat: 19.0825, lng: 72.885 },
  },
  {
    id: "NXC-2026-1039",
    title: "Low water pressure during morning distribution hours",
    description:
      "Several upper-floor households on Lakeview East Street report almost no flow between 6:30 AM and 8:00 AM since earlier this week.",
    category: "Water Supply",
    priority: "Medium",
    ward: "Ward 7 – Lakeview",
    location: "Lakeview East Street",
    landmark: "Near Municipal Primary School",
    department: "Water Supply & Drainage (Mock)",
    submittedOn: "2026-12-22",
    updatedOn: "2026-12-23",
    status: "In Progress",
    relatedIds: ["NXC-2026-1041"],
    incidentRef: "INC-DEMO-019",
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1039 created (mock record).",
        date: "2026-12-22",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Reviewed",
        description: "Flagged for distribution-line pressure check (mock).",
        date: "2026-12-22",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check (Illustrative)",
        description: "Grouped visually with NXC-2026-1041 for demo review.",
        date: "2026-12-23",
        state: "completed",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Line Check Underway (Mock)",
        description: "Illustrative status only — no live department action.",
        date: "2026-12-23",
        state: "current",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Outcome Verification",
        description: "Not started yet.",
        state: "upcoming",
      },
    ],
    verificationNote: "Verification has not occurred yet.",
    coordinates: { lat: 19.0832, lng: 72.8858 },
  },
  {
    id: "NXC-2026-1033",
    title: "Streetlights not working on MG Road",
    description:
      "Four consecutive streetlight poles near the pedestrian crossing on MG Road stopped turning on after dusk, lowering visibility for commuters.",
    category: "Electricity",
    priority: "Medium",
    ward: "Ward 14 – MG Road",
    location: "MG Road, Poles 18–21",
    landmark: "Near Central Post Office",
    department: "Electrical Maintenance (Mock)",
    submittedOn: "2026-12-20",
    updatedOn: "2026-12-23",
    status: "Resolved",
    relatedIds: [],
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1033 created (mock record).",
        date: "2026-12-20",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Reviewed",
        description: "Categorized as Electrical Maintenance (mock).",
        date: "2026-12-20",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check",
        description: "No other matching reports in this sample dataset.",
        date: "2026-12-21",
        state: "completed",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Work Marked Complete (Mock)",
        description: "Simulated feeder-relay replacement completed in demo data.",
        date: "2026-12-23",
        state: "completed",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Verification (Not Recorded)",
        description: "Prototype placeholder — no real citizen verification has occurred.",
        state: "current",
      },
    ],
    verificationNote:
      "Marked 'Resolved' in sample data only. No actual community verification has been recorded.",
    coordinates: { lat: 19.069, lng: 72.871 },
  },
  {
    id: "NXC-2026-1027",
    title: "Garbage not collected for over a week",
    description:
      "Scheduled morning waste collection missed the corner bin point in Shivaji Nagar Lane 2, leaving overflowing waste along the footpath.",
    category: "Sanitation",
    priority: "High",
    ward: "Ward 5 – Shivaji Nagar",
    location: "Lane 2 Bin Point, Shivaji Nagar",
    landmark: "Near Vegetable Market Annex",
    department: "Sanitation & Waste Management (Mock)",
    submittedOn: "2026-12-17",
    updatedOn: "2026-12-21",
    status: "In Progress",
    relatedIds: [],
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1027 created (mock record).",
        date: "2026-12-17",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Reviewed",
        description: "Assigned to Sanitation category in sample data.",
        date: "2026-12-18",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check",
        description: "No linked sample reports.",
        date: "2026-12-18",
        state: "completed",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Pickup Route Coordination (Mock)",
        description: "Simulated route update pending confirmation.",
        date: "2026-12-21",
        state: "current",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Outcome Verification",
        description: "Not started yet.",
        state: "upcoming",
      },
    ],
    verificationNote: "Verification has not occurred yet.",
    coordinates: { lat: 19.0795, lng: 72.868 },
  },
  {
    id: "NXC-2026-1019",
    title: "Broken benches and fencing at Central Park",
    description:
      "Two seating benches along the east walking track have detached wooden slats and a section of the perimeter fence is bent inward.",
    category: "Parks & Environment",
    priority: "Low",
    ward: "Ward 3 – Civil Lines",
    location: "Central Park, East Walking Track",
    landmark: "Near North Fountain Gate",
    department: "Parks & Horticulture (Mock)",
    submittedOn: "2026-12-12",
    updatedOn: "2026-12-19",
    status: "Resolved",
    relatedIds: [],
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1019 created (mock record).",
        date: "2026-12-12",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Reviewed",
        description: "Reviewed under Parks & Environment (mock).",
        date: "2026-12-13",
        state: "completed",
      },
      {
        id: "TL-3",
        step: "Related Check",
        label: "Related Complaint Check",
        description: "No related sample reports.",
        date: "2026-12-14",
        state: "completed",
      },
      {
        id: "TL-4",
        step: "Department Action",
        label: "Maintenance Completed (Mock)",
        description: "Simulated bench repair logged in demo data.",
        date: "2026-12-19",
        state: "completed",
      },
      {
        id: "TL-5",
        step: "Verification",
        label: "Citizen Verification (Not Recorded)",
        description: "Prototype placeholder — no actual verification captured yet.",
        state: "current",
      },
    ],
    verificationNote:
      "Marked 'Resolved' in sample data only. No actual community verification has been recorded.",
    coordinates: { lat: 19.086, lng: 72.874 },
  },
  {
    id: "NXC-2026-1012",
    title: "Unauthorised parking blocking footpath",
    description:
      "Commercial vehicles regularly park over the tiled pedestrian walkway near the corner market, forcing pedestrians onto the main road.",
    category: "Public Safety",
    priority: "Medium",
    ward: "Ward 9 – Station Road",
    location: "Station Road Footpath, West Side",
    landmark: "Adjacent to Old Cinema Lane",
    department: "Traffic & Enforcement (Mock)",
    submittedOn: "2026-12-08",
    updatedOn: "2026-12-11",
    status: "Rejected",
    relatedIds: [],
    evidence: [],
    timeline: [
      {
        id: "TL-1",
        step: "Submitted",
        label: "Complaint Submitted",
        description: "Individual ticket ID NXC-2026-1012 created (mock record).",
        date: "2026-12-08",
        state: "completed",
      },
      {
        id: "TL-2",
        step: "Under Review",
        label: "Reviewed & Redirected (Mock)",
        description: "Example rejected entry — sample note indicates out-of-scope jurisdiction.",
        date: "2026-12-11",
        state: "rejected",
      },
    ],
    verificationNote: "Not applicable for rejected sample entry.",
    coordinates: { lat: 19.065, lng: 72.881 },
  },
];

// Preserves the core Complaint list shape expected by existing components.
export const recentComplaints: Complaint[] = complaintDetails.slice(0, 6).map((item) => ({
  id: item.id,
  title: item.title,
  category: item.category,
  submittedOn: item.submittedOn,
  status: item.status,
}));

export const allComplaints: Complaint[] = complaintDetails.map((item) => ({
  id: item.id,
  title: item.title,
  category: item.category,
  submittedOn: item.submittedOn,
  status: item.status,
}));

export function getComplaintDetailById(id: string): ComplaintDetail | undefined {
  return complaintDetails.find((item) => item.id.toLowerCase() === id.trim().toLowerCase());
}

const totalCount = complaintDetails.length;
const pendingCount = complaintDetails.filter((c) => c.status === "Pending").length;
const inProgressCount = complaintDetails.filter((c) => c.status === "In Progress").length;
const resolvedCount = complaintDetails.filter((c) => c.status === "Resolved").length;
const rejectedCount = complaintDetails.filter((c) => c.status === "Rejected").length;

export const complaintStats: StatItem[] = [
  {
    key: "total",
    label: "Total Complaints",
    value: totalCount,
    helper: `${rejectedCount} rejected in sample data`,
    tone: "brand",
  },
  {
    key: "pending",
    label: "Pending",
    value: pendingCount,
    helper: "Awaiting initial review",
    tone: "amber",
  },
  {
    key: "inProgress",
    label: "In Progress",
    value: inProgressCount,
    helper: "Simulated department workflow",
    tone: "sky",
  },
  {
    key: "resolved",
    label: "Resolved",
    value: resolvedCount,
    helper: `${totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0}% of sample records`,
    tone: "emerald",
  },
];

export const illustrativeIncidentGroups: IncidentSuggestionGroup[] = [
  {
    code: "INC-DEMO-014",
    title: "Sector 12 Junction Road Surface & Drainage",
    category: "Roads & Infrastructure",
    ward: "Ward 12 – Sector 12",
    department: "Public Works Department (Mock)",
    status: "Suggested (Illustrative)",
    summary:
      "Example showing how two separate road-surface complaints at the same junction could be reviewed as a common community incident while preserving both ticket IDs.",
    complaintIds: ["NXC-2026-1048", "NXC-2026-1045"],
    caveat: "Illustrative example only — not generated by AI and not merged.",
  },
  {
    code: "INC-DEMO-019",
    title: "Ward 7 Morning Water Pressure Drop",
    category: "Water Supply",
    ward: "Ward 7 – Lakeview",
    department: "Water Supply & Drainage (Mock)",
    status: "Under Coordination (Mock)",
    summary:
      "Example illustrating how related supply reports in adjacent streets can help officers coordinate one pipeline inspection instead of disconnected responses.",
    complaintIds: ["NXC-2026-1041", "NXC-2026-1039"],
    caveat: "Illustrative example only — no real incident record or officer assignment exists.",
  },
];

export const initialNotifications: NotificationItem[] = [
  {
    id: "NTF-1",
    title: "Status updated (mock): NXC-2026-1048",
    message: "Your sample complaint for Sector 12 main junction is shown as In Progress.",
    category: "Status",
    date: "2026-12-28",
    read: false,
    href: "/complaints/NXC-2026-1048",
    complaintId: "NXC-2026-1048",
  },
  {
    id: "NTF-2",
    title: "Illustrative related-issue preview",
    message:
      "NXC-2026-1048 and NXC-2026-1045 are linked visually under INC-DEMO-014 as a prototype example. Both ticket IDs stay separate.",
    category: "Incident",
    date: "2026-12-28",
    read: false,
    href: "/complaints/NXC-2026-1045",
    complaintId: "NXC-2026-1045",
  },
  {
    id: "NTF-3",
    title: "Verification placeholder ready",
    message:
      "NXC-2026-1033 is marked Resolved in mock data. Community outcome verification is not implemented yet.",
    category: "Verification",
    date: "2026-12-23",
    read: false,
    href: "/complaints/NXC-2026-1033",
    complaintId: "NXC-2026-1033",
  },
  {
    id: "NTF-4",
    title: "Frontend prototype environment",
    message:
      "All records, statuses, and profile details shown in this portal are local mock data for UI review.",
    category: "System",
    date: "2026-12-20",
    read: true,
    href: "/track",
  },
];

export const UNREAD_NOTIFICATIONS_COUNT = initialNotifications.filter((n) => !n.read).length;

export const navItems: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/" },
  { key: "complaints", label: "My Complaints", href: "/complaints", badge: totalCount },
  { key: "submit", label: "Submit Complaint", href: "/complaints/new" },
  { key: "track", label: "Track Complaint", href: "/track" },
  {
    key: "notifications",
    label: "Notifications",
    href: "/notifications",
    badge: UNREAD_NOTIFICATIONS_COUNT,
  },
  { key: "settings", label: "Settings", href: "/settings" },
];

export const accountNavItems: NavItem[] = [
  { key: "profile", label: "Profile", href: "/profile" },
];

export const quickActions: QuickAction[] = [
  {
    key: "submit",
    title: "Submit New Complaint",
    description: "Walk through the multi-section civic report form (UI preview).",
    href: "/complaints/new",
  },
  {
    key: "track",
    title: "Track Complaint",
    description: "Search by ticket ID to view status timeline and incident context.",
    href: "/track",
  },
  {
    key: "notifications",
    title: "View Notifications",
    description: "Review sample updates and verification placeholders.",
    href: "/notifications",
  },
];
