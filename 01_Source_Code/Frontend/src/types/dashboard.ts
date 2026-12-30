export type ComplaintStatus = "Pending" | "In Progress" | "Resolved" | "Rejected" | "Withdrawn";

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

export type EvidenceAiVerdict = "AI_GENERATED" | "LIKELY_REAL" | "UNCERTAIN" | "NOT_APPLICABLE";

export interface EvidenceAiAnalysis {
  verdict: EvidenceAiVerdict;
  confidence: number; // 0-100
  label: string;
  detectedTool?: string;
  method: "metadata" | "vision" | "hybrid" | "none";
  signals: string[];
  analyzedAtIso?: string;
}

export interface EvidenceExifGps {
  lat: number;
  lng: number;
  altitudeMeters?: number;
  gpsDateStamp?: string;
  gpsTimeStamp?: string;
  resolvedAddress?: string;
}

export interface EvidenceUploadLocation {
  address?: string;
  ward?: string;
  lat?: number;
  lng?: number;
}

export interface EvidenceRawTag {
  key: string;
  value: string;
}

export interface EvidenceMetadata {
  mimeType?: string;
  fileExtension?: string;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  megapixels?: string;
  aspectRatio?: string;
  colorDepth?: string;
  bitsPerPixel?: string;
  dpi?: string;
  hasAlpha?: boolean;
  lastModifiedIso?: string;
  uploadedAtIso?: string;
  sha256Prefix?: string;
  cameraMake?: string;
  cameraModel?: string;
  lensMake?: string;
  lensModel?: string;
  exposureTime?: string;
  fNumber?: string;
  iso?: number;
  focalLength?: string;
  focalLength35mm?: string;
  flash?: string;
  whiteBalance?: string;
  exposureProgram?: string;
  meteringMode?: string;
  orientation?: string;
  colorSpace?: string;
  software?: string;
  artist?: string;
  copyright?: string;
  imageDescription?: string;
  dateTimeOriginal?: string;
  dateTimeDigitized?: string;
  dateTimeModifiedExif?: string;
  offsetTimeOriginal?: string;
  hasExif?: boolean;
  hasXmp?: boolean;
  hasIccProfile?: boolean;
  hasIptc?: boolean;
  hasC2pa?: boolean;
  exifGps?: EvidenceExifGps;
  uploadLocation?: EvidenceUploadLocation;
  aiMetadataTags?: string[];
  rawTextChunks?: EvidenceRawTag[];
  aiAnalysis?: EvidenceAiAnalysis;
}

export interface EvidencePreview {
  id: string;
  fileName: string;
  kind: "Photo" | "Document";
  sizeLabel: string;
  note: string;
  mimeType?: string;
  previewDataUrl?: string;
  metadata?: EvidenceMetadata;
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
