"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardPen,
  Clock,
  ExternalLink,
  FileImage,
  FileText,
  Layers,
  LoaderCircle,
  MapPin,
  Paperclip,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import OfficerWorkflowTimeline from "./OfficerWorkflowTimeline";
import OfficerIntelligencePanel, {
  type SerializedOfficerIntelligence,
} from "./OfficerIntelligencePanel";
import { translateWorkflowStatus, workflowStatusStyle } from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, TextArea } from "@/components/ui/FormField";
import LocationPreviewMap from "@/components/citizen/LocationPreviewMap";
import { haversineDistanceKm } from "@/lib/evidenceMetadata";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { EvidencePreview } from "@/types/dashboard";
import type { OfficerGrievanceItem, OfficerWorkflowStatus } from "@/types/officer";

interface OfficerCaseDetailViewProps {
  grievance: OfficerGrievanceItem;
  intelligence: SerializedOfficerIntelligence;
}

export default function OfficerCaseDetailView({
  grievance,
  intelligence,
}: OfficerCaseDetailViewProps) {
  const router = useRouter();
  const { t, tCategory, locale } = useI18n();

  const [workflowStatus, setWorkflowStatus] = useState<OfficerWorkflowStatus>(
    grievance.workflowStatus,
  );
  const [notes, setNotes] = useState<string[]>(grievance.resolutionNotesDraft);
  const [noteDraft, setNoteDraft] = useState<string>("");
  const [actionLog, setActionLog] = useState<string[]>([]);
  const [pendingTarget, setPendingTarget] = useState<OfficerWorkflowStatus | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidencePreview | null>(null);

  const isTerminal = workflowStatus === "Resolved" || workflowStatus === "Rejected";
  const hasAiFlaggedEvidence = grievance.evidence.some(
    (ev) => ev.metadata?.aiAnalysis?.verdict === "AI_GENERATED",
  );

  const persistUpdate = async (payload: {
    workflowStatus?: OfficerWorkflowStatus;
    note?: string;
  }): Promise<OfficerGrievanceItem | null> => {
    setSaving(true);
    setNoteError(null);
    try {
      const res = await fetch(`/api/officer/grievances/${encodeURIComponent(grievance.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        grievance?: OfficerGrievanceItem;
        error?: string;
      };
      if (!res.ok || !data.grievance) {
        setNoteError(data.error || "Failed to save update in PostgreSQL.");
        return null;
      }
      setWorkflowStatus(data.grievance.workflowStatus);
      setNotes(data.grievance.resolutionNotesDraft);
      router.refresh();
      return data.grievance;
    } catch {
      setNoteError("Network error while saving update to PostgreSQL.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const cleaned = noteDraft.trim();
    if (!cleaned) return;
    const updated = await persistUpdate({ note: cleaned });
    if (updated) {
      setNoteDraft("");
    }
  };

  const requestTransition = (target: OfficerWorkflowStatus): void => {
    setNoteError(null);
    if (target === "Awaiting Verification" && notes.length === 0) {
      setNoteError(t("officerOps.actionNoteRequired"));
      return;
    }
    setPendingTarget(target);
  };

  const confirmTransition = async (): Promise<void> => {
    if (!pendingTarget) return;
    const fromLabel = translateWorkflowStatus(workflowStatus, t);
    const toLabel = translateWorkflowStatus(pendingTarget, t);
    const updated = await persistUpdate({ workflowStatus: pendingTarget });
    if (updated) {
      setActionLog((prev) => [
        t("officerOps.actionHistoryEntry", { from: fromLabel, to: toLabel }),
        ...prev,
      ]);
      setPendingTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href="/officer/grievances" variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("officer.backToQueue")}
        </Button>
      </div>

      {/* Section 1: Grievance Information */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-info-text">{grievance.id}</span>
              <span className="text-fg-muted" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-fg-muted">
                {tCategory(grievance.category)}
              </span>
              {grievance.isOverdue && (
                <span className="rounded bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-text ring-1 ring-warning-ring">
                  {t("officerOps.overdueBadge")}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-fg sm:text-2xl">
              {grievance.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
              {grievance.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={grievance.priority} />
            <span
              className={cn(
                "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
                workflowStatusStyle(workflowStatus),
              )}
            >
              {translateWorkflowStatus(workflowStatus, t)}
            </span>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("complaints.departmentLabel")}</dt>
            <dd className="mt-1 text-fg-secondary">{grievance.department}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("complaints.ward")}</dt>
            <dd className="mt-1 text-fg-secondary">{grievance.ward}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("dashboard.colSubmitted")}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-fg">
              <Calendar className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
              <time dateTime={grievance.submittedOn}>
                {formatDate(grievance.submittedOn, locale)}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("officer.assignmentPreview")}</dt>
            <dd className="mt-1 flex items-start gap-1.5 text-xs text-fg-muted">
              <UserCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-solid"
                aria-hidden="true"
              />
              <span>
                {workflowStatus === "Submitted"
                  ? t("officer.unassignedLabel")
                  : t("officer.noRealOfficerLabel")}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Section 2: Lifecycle Workflow Timeline */}
      <OfficerWorkflowTimeline currentStatus={workflowStatus} />

      {/* Section 3: Policy Evaluation, AI Suggestion, Similar Cases & Duplicate Suggestions */}
      <OfficerIntelligencePanel grievanceId={grievance.id} intelligence={intelligence} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Officer Actions */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div>
                <h3 className="text-base font-semibold text-fg">{t("officerOps.actionsTitle")}</h3>
                <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.actionsNotice")}</p>
              </div>
            </div>

            {isTerminal ? (
              <p className="mt-4 rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs text-fg-secondary">
                {t("officerOps.actionCompletedNote", {
                  status: translateWorkflowStatus(workflowStatus, t),
                })}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2.5">
                  {workflowStatus === "Submitted" && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => requestTransition("Under Review")}
                    >
                      {t("officerOps.actionUnderReview")}
                    </Button>
                  )}

                  {(workflowStatus === "Under Review" || workflowStatus === "Assigned") && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => requestTransition("In Progress")}
                    >
                      {t("officerOps.actionStartProgress")}
                    </Button>
                  )}

                  {workflowStatus === "In Progress" && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => requestTransition("Awaiting Verification")}
                    >
                      {t("officerOps.actionSubmitVerification")}
                    </Button>
                  )}

                  {workflowStatus === "Awaiting Verification" && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={saving}
                      onClick={() => requestTransition("Resolved")}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {t("officerOps.actionMarkResolved")}
                    </Button>
                  )}

                  {workflowStatus === "In Progress" && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      onClick={() => requestTransition("Resolved")}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {t("officerOps.actionMarkResolved")}
                    </Button>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => requestTransition("Rejected")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger-ring bg-danger-soft px-3 text-xs font-semibold text-danger-text transition-colors hover:opacity-90 disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Reject Case
                  </button>
                </div>

                {noteError && (
                  <p role="alert" className="text-xs font-medium text-danger-text">
                    {noteError}
                  </p>
                )}
              </div>
            )}

            {actionLog.length > 0 && (
              <div className="mt-4 border-t border-border-subtle pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                  {t("officerOps.actionHistoryTitle")}
                </p>
                <ul className="mt-2 space-y-1.5">
                  {actionLog.map((entry, idx) => (
                    <li
                      key={`${idx}-${entry}`}
                      className="rounded-lg border border-info-ring bg-info-soft px-3 py-2 text-xs text-info-text"
                    >
                      {entry}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Resolution Notes Composer */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <ClipboardPen className="h-4 w-4 text-info-text" aria-hidden="true" />
                <h3 className="text-base font-semibold text-fg">{t("officer.notesTitle")}</h3>
              </div>
              <span className="rounded-full border border-accent-ring bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent-text">
                Saved to PostgreSQL
              </span>
            </div>

            <form onSubmit={(e) => void handleAddNote(e)} className="mt-4 space-y-3">
              <FormField
                id="officer-case-note"
                label={t("officer.notesInputLabel")}
                hint={t("officer.notesInputHint")}
              >
                <TextArea
                  id="officer-case-note"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  rows={3}
                  disabled={saving}
                  placeholder={t("officer.notesPlaceholder")}
                />
              </FormField>
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={saving || !noteDraft.trim()}>
                  {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {saving ? "Saving..." : t("officer.notesAddBtn")}
                </Button>
              </div>
            </form>

            <div className="mt-5 space-y-2.5 border-t border-border-subtle pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {t("officer.notesHistory", { count: notes.length })}
              </p>
              {notes.length === 0 ? (
                <p className="text-xs text-fg-muted">{t("officer.notesEmpty")}</p>
              ) : (
                <ul className="space-y-2">
                  {notes.map((note, idx) => (
                    <li
                      key={`${idx}-${note.slice(0, 16)}`}
                      className="rounded-xl border border-border-subtle bg-surface-elevated p-3 text-xs leading-relaxed text-fg-secondary sm:text-sm"
                    >
                      {note}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Supporting Evidence, Image Metadata & AI Authenticity */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-info-text" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-semibold text-fg">
                    Evidence Photos, Full Metadata &amp; AI Authenticity
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    Photo preview, GPS location, capture &amp; upload timestamps, camera EXIF,
                    technical specs, and AI-generated detection report.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-0.5 text-[11px] font-semibold text-fg-secondary">
                {grievance.evidence.length} file{grievance.evidence.length === 1 ? "" : "s"}
              </span>
            </div>

            {hasAiFlaggedEvidence && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger-ring bg-danger-soft px-4 py-3 text-xs leading-relaxed text-danger-text"
              >
                <Bot className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">AI-Generated Image Flagged on This Complaint</p>
                  <p className="mt-0.5">
                    At least one attached photo shows AI-generation metadata or visual artifacts.
                    Verify the site physically before dispatching heavy resources or closing.
                  </p>
                </div>
              </div>
            )}

            {grievance.evidence.length === 0 ? (
              <p className="mt-4 text-xs text-fg-muted">{t("complaints.evidenceEmpty")}</p>
            ) : (
              <div className="mt-4 space-y-5">
                {grievance.evidence.map((ev) => {
                  const meta = ev.metadata;
                  const ai = meta?.aiAnalysis;
                  const isAi = ai?.verdict === "AI_GENERATED";
                  const isReal = ai?.verdict === "LIKELY_REAL";
                  const cameraInfo = [meta?.cameraMake, meta?.cameraModel]
                    .filter(Boolean)
                    .join(" ");
                  const lensInfo = [meta?.lensMake, meta?.lensModel].filter(Boolean).join(" ");
                  const opticsSummary = [
                    meta?.fNumber,
                    meta?.exposureTime,
                    meta?.iso ? `ISO ${meta.iso}` : null,
                    meta?.focalLength,
                    meta?.focalLength35mm,
                    meta?.flash ? `Flash: ${meta.flash}` : null,
                    meta?.whiteBalance ? `WB: ${meta.whiteBalance}` : null,
                    meta?.exposureProgram,
                    meta?.meteringMode ? `Metering: ${meta.meteringMode}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  const techSpecs = [
                    meta?.width && meta?.height ? `${meta.width} × ${meta.height} px` : null,
                    meta?.megapixels,
                    meta?.aspectRatio ? `Ratio ${meta.aspectRatio}` : null,
                    meta?.colorDepth,
                    meta?.colorSpace,
                    meta?.dpi,
                    meta?.bitsPerPixel,
                    meta?.orientation,
                    meta?.hasAlpha !== undefined
                      ? meta.hasAlpha
                        ? "Has Alpha"
                        : "Opaque"
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  const formatIsoLocal = (iso?: string): string | null => {
                    if (!iso) return null;
                    const d = new Date(iso);
                    if (Number.isNaN(d.getTime())) return iso;
                    return d.toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "medium",
                    });
                  };

                  const gpsDistanceKm =
                    meta?.exifGps &&
                    Number.isFinite(grievance.coordinates.lat) &&
                    Number.isFinite(grievance.coordinates.lng)
                      ? haversineDistanceKm(
                          meta.exifGps.lat,
                          meta.exifGps.lng,
                          grievance.coordinates.lat,
                          grievance.coordinates.lng,
                        )
                      : null;

                  const headerFlags = [
                    meta?.hasExif ? "EXIF" : null,
                    meta?.hasXmp ? "XMP" : null,
                    meta?.hasIptc ? "IPTC" : null,
                    meta?.hasIccProfile ? "ICC" : null,
                    meta?.hasC2pa ? "C2PA" : null,
                  ].filter(Boolean);

                  const reportedLocAddress =
                    meta?.uploadLocation?.address || grievance.location;
                  const reportedLocWard = meta?.uploadLocation?.ward || grievance.ward;
                  const reportedLat =
                    meta?.uploadLocation?.lat ?? grievance.coordinates.lat;
                  const reportedLng =
                    meta?.uploadLocation?.lng ?? grievance.coordinates.lng;

                  return (
                    <article
                      key={ev.id}
                      className={cn(
                        "overflow-hidden rounded-xl border bg-surface-elevated/40",
                        isAi ? "border-danger-ring" : "border-border-subtle",
                      )}
                    >
                      <div className="flex flex-col gap-4 p-4">
                        {/* Top row: Large Photo Preview + Header + Verdict */}
                        <div className="flex flex-col gap-4 sm:flex-row">
                          <div className="shrink-0 sm:w-52">
                            {ev.previewDataUrl ? (
                              <button
                                type="button"
                                onClick={() => setSelectedEvidence(ev)}
                                className="group relative block h-44 w-full overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm"
                                title="Click to view full-resolution photo"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={ev.previewDataUrl}
                                  alt={ev.fileName}
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                                <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Click to Zoom
                                </span>
                              </button>
                            ) : (
                              <div className="flex h-44 w-full flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface text-fg-muted">
                                {ev.kind === "Document" ? (
                                  <FileText className="h-8 w-8 text-info-text" aria-hidden="true" />
                                ) : (
                                  <FileImage className="h-8 w-8 text-info-text" aria-hidden="true" />
                                )}
                                <span className="mt-1.5 text-xs font-medium">{ev.kind}</span>
                                <span className="mt-0.5 text-[10px]">No image data stored</span>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-2.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-fg">
                                  {ev.fileName}
                                </p>
                                <p className="mt-0.5 text-xs text-fg-muted">
                                  {ev.kind} · {ev.sizeLabel}
                                  {meta?.fileSizeBytes
                                    ? ` (${meta.fileSizeBytes.toLocaleString("en-IN")} bytes)`
                                    : ""}
                                  {ev.mimeType ? ` · ${ev.mimeType}` : ""}
                                </p>
                              </div>

                              {isAi ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-xs font-bold text-danger-text ring-1 ring-danger-ring">
                                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                                  AI Generated ({ai.confidence}%)
                                </span>
                              ) : isReal ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-text ring-1 ring-accent-ring">
                                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  Likely Authentic ({ai.confidence}%)
                                </span>
                              ) : ai?.verdict === "NOT_APPLICABLE" ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-fg-muted ring-1 ring-border-subtle">
                                  Document
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning-text ring-1 ring-warning-ring">
                                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                  {ai ? `${ai.label} (${ai.confidence}%)` : "No EXIF / Unverified"}
                                </span>
                              )}
                            </div>

                            {/* Quick Highlights: Location & Time cards */}
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div className="rounded-lg border border-border-subtle bg-surface p-2.5 text-xs">
                                <p className="flex items-center gap-1 text-[11px] font-semibold text-fg-muted">
                                  <MapPin className="h-3 w-3 text-info-text" aria-hidden="true" />
                                  Photo &amp; Submission Location
                                </p>
                                {meta?.exifGps ? (
                                  <div className="mt-1 space-y-0.5">
                                    <p className="font-medium text-fg">
                                      {meta.exifGps.resolvedAddress || "EXIF GPS Captured"}
                                    </p>
                                    <p className="font-mono text-[11px] text-info-text">
                                      {meta.exifGps.lat}, {meta.exifGps.lng}
                                      {meta.exifGps.altitudeMeters !== undefined
                                        ? ` · ${meta.exifGps.altitudeMeters}m alt`
                                        : ""}
                                    </p>
                                  </div>
                                ) : (
                                  <div className="mt-1 space-y-0.5">
                                    <p className="text-[11px] font-medium text-warning-text">
                                      No GPS embedded in photo EXIF
                                    </p>
                                    <p className="text-[11px] text-fg-secondary">
                                      Reported: {reportedLocAddress} ({reportedLocWard})
                                    </p>
                                  </div>
                                )}
                              </div>

                              <div className="rounded-lg border border-border-subtle bg-surface p-2.5 text-xs">
                                <p className="flex items-center gap-1 text-[11px] font-semibold text-fg-muted">
                                  <Clock className="h-3 w-3 text-info-text" aria-hidden="true" />
                                  Capture &amp; Upload Time
                                </p>
                                <div className="mt-1 space-y-0.5 text-[11px] text-fg-secondary">
                                  <p>
                                    <span className="font-medium text-fg">EXIF Taken:</span>{" "}
                                    {meta?.dateTimeOriginal
                                      ? `${meta.dateTimeOriginal}${meta.offsetTimeOriginal ? ` (${meta.offsetTimeOriginal})` : ""}`
                                      : "Not in EXIF"}
                                  </p>
                                  <p>
                                    <span className="font-medium text-fg">File Modified:</span>{" "}
                                    {formatIsoLocal(meta?.lastModifiedIso) || "Unavailable"}
                                  </p>
                                  <p>
                                    <span className="font-medium text-fg">Uploaded:</span>{" "}
                                    {formatIsoLocal(meta?.uploadedAtIso) ||
                                      formatDate(grievance.submittedOn, locale)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Complete Structured Metadata Table */}
                        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
                          <table className="w-full border-collapse text-left text-xs">
                            <tbody className="divide-y divide-border-subtle">
                              <tr>
                                <th className="w-40 bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  AI Origin Verdict
                                </th>
                                <td className="px-3 py-2 font-medium text-fg">
                                  {ai ? (
                                    <span className={isAi ? "font-bold text-danger-text" : ""}>
                                      {ai.label} ({ai.confidence}%)
                                      {ai.detectedTool ? ` · ${ai.detectedTool}` : ""}
                                      {ai.method !== "none" ? ` · method: ${ai.method}` : ""}
                                    </span>
                                  ) : (
                                    <span className="text-fg-muted">Not analyzed</span>
                                  )}
                                </td>
                              </tr>

                              <tr>
                                <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  Photo EXIF Location
                                </th>
                                <td className="px-3 py-2 text-fg-secondary">
                                  {meta?.exifGps ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-medium text-fg">
                                        {meta.exifGps.resolvedAddress
                                          ? `${meta.exifGps.resolvedAddress} · `
                                          : ""}
                                      </span>
                                      <span className="font-mono text-[11px] text-info-text">
                                        {meta.exifGps.lat}, {meta.exifGps.lng}
                                        {meta.exifGps.altitudeMeters !== undefined
                                          ? ` (${meta.exifGps.altitudeMeters}m)`
                                          : ""}
                                      </span>
                                      <a
                                        href={`https://www.google.com/maps?q=${meta.exifGps.lat},${meta.exifGps.lng}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 rounded bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info-text hover:underline"
                                      >
                                        Maps
                                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                      </a>
                                      {gpsDistanceKm !== null && (
                                        <span
                                          className={cn(
                                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                            gpsDistanceKm > 2
                                              ? "bg-danger-soft text-danger-text"
                                              : "bg-accent-soft text-accent-text",
                                          )}
                                        >
                                          {gpsDistanceKm < 1
                                            ? `${Math.round(gpsDistanceKm * 1000)}m from complaint site`
                                            : `${gpsDistanceKm.toFixed(1)} km from complaint site`}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span>
                                      Not embedded in image EXIF ·{" "}
                                      <span className="text-fg">
                                        Complaint Location: {reportedLocAddress} ({reportedLocWard})
                                      </span>{" "}
                                      <span className="font-mono text-[11px] text-fg-muted">
                                        [{reportedLat.toFixed(5)}, {reportedLng.toFixed(5)}]
                                      </span>
                                    </span>
                                  )}
                                </td>
                              </tr>

                              <tr>
                                <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  All Timestamps
                                </th>
                                <td className="px-3 py-2 text-fg-secondary">
                                  {[
                                    meta?.dateTimeOriginal
                                      ? `Original: ${meta.dateTimeOriginal}${meta.offsetTimeOriginal ? ` ${meta.offsetTimeOriginal}` : ""}`
                                      : null,
                                    meta?.dateTimeDigitized &&
                                    meta.dateTimeDigitized !== meta.dateTimeOriginal
                                      ? `Digitized: ${meta.dateTimeDigitized}`
                                      : null,
                                    meta?.dateTimeModifiedExif
                                      ? `EXIF Modified: ${meta.dateTimeModifiedExif}`
                                      : null,
                                    meta?.exifGps?.gpsDateStamp || meta?.exifGps?.gpsTimeStamp
                                      ? `GPS UTC: ${[meta.exifGps.gpsDateStamp, meta.exifGps.gpsTimeStamp].filter(Boolean).join(" ")}`
                                      : null,
                                    meta?.lastModifiedIso
                                      ? `File Modified: ${formatIsoLocal(meta.lastModifiedIso)}`
                                      : null,
                                    meta?.uploadedAtIso
                                      ? `Uploaded: ${formatIsoLocal(meta.uploadedAtIso)}`
                                      : `Submitted On: ${formatDate(grievance.submittedOn, locale)}`,
                                  ]
                                    .filter(Boolean)
                                    .join("  |  ")}
                                </td>
                              </tr>

                              <tr>
                                <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  Camera &amp; Lens
                                </th>
                                <td className="px-3 py-2 text-fg-secondary">
                                  {cameraInfo || lensInfo
                                    ? [cameraInfo, lensInfo ? `Lens: ${lensInfo}` : null]
                                        .filter(Boolean)
                                        .join(" · ")
                                    : "Not present (EXIF camera tags stripped or synthetic image)"}
                                </td>
                              </tr>

                              {opticsSummary && (
                                <tr>
                                  <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                    Exposure &amp; Optics
                                  </th>
                                  <td className="px-3 py-2 text-fg-secondary">{opticsSummary}</td>
                                </tr>
                              )}

                              <tr>
                                <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  Image Technical Specs
                                </th>
                                <td className="px-3 py-2 text-fg-secondary">
                                  {techSpecs || `${ev.kind} · ${ev.sizeLabel}`}
                                </td>
                              </tr>

                              <tr>
                                <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  Software / Author
                                </th>
                                <td className="px-3 py-2 text-fg-secondary">
                                  {[
                                    meta?.software ? `Software: ${meta.software}` : null,
                                    meta?.artist ? `Author: ${meta.artist}` : null,
                                    meta?.copyright ? `Copyright: ${meta.copyright}` : null,
                                    meta?.imageDescription
                                      ? `Desc: ${meta.imageDescription}`
                                      : null,
                                    meta?.aiMetadataTags?.length
                                      ? `AI Tags: ${meta.aiMetadataTags.join(", ")}`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ") || "None detected"}
                                </td>
                              </tr>

                              <tr>
                                <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                  Headers &amp; Integrity
                                </th>
                                <td className="px-3 py-2 font-mono text-[11px] text-fg-muted">
                                  {headerFlags.length > 0
                                    ? `Blocks: ${headerFlags.join(", ")}`
                                    : "No EXIF/XMP/IPTC/C2PA blocks"}
                                  {meta?.sha256Prefix ? ` · SHA-256: ${meta.sha256Prefix}` : ""}
                                </td>
                              </tr>

                              {meta?.rawTextChunks && meta.rawTextChunks.length > 0 && (
                                <tr>
                                  <th className="bg-surface-elevated/60 px-3 py-2 font-medium text-fg-muted">
                                    Embedded Tags
                                  </th>
                                  <td className="px-3 py-2 text-[11px] text-fg-secondary">
                                    <ul className="space-y-1">
                                      {meta.rawTextChunks.map((tag, idx) => (
                                        <li key={idx} className="break-all">
                                          <span className="font-semibold text-fg">{tag.key}:</span>{" "}
                                          {tag.value}
                                        </li>
                                      ))}
                                    </ul>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>

                        {ai?.signals && ai.signals.length > 0 && (
                          <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-[11px] text-fg-secondary">
                            <p className="font-semibold text-fg">AI &amp; Forensic Signals:</p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4">
                              {ai.signals.map((sig, i) => (
                                <li key={i}>{sig}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Location Preview */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
              <MapPin className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("officerOps.locationSectionTitle")}
            </h3>
            <p className="mt-1 text-sm text-fg-secondary">
              {grievance.location}
              {grievance.landmark ? ` · ${grievance.landmark}` : ""}
            </p>
            <div className="mt-4">
              <LocationPreviewMap
                lat={grievance.coordinates.lat}
                lng={grievance.coordinates.lng}
                label={`${grievance.id}: ${grievance.location}`}
              />
            </div>
          </section>
        </div>

        {/* Right Column */}
        <aside className="space-y-5">
          {/* Citizen Submission & Evidence */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">
              {t("officerOps.citizenSubmissionTitle")}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
              {t("officerOps.citizenSubmissionNote")}
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-fg-secondary">
              {grievance.citizenDetailsNote}
            </p>

            <div className="mt-4 border-t border-border-subtle pt-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <Paperclip className="h-3.5 w-3.5 text-warning-solid" aria-hidden="true" />
                {t("complaints.evidenceTitle")}
              </h4>
              {grievance.evidence.length === 0 ? (
                <p className="mt-1.5 text-xs text-fg-muted">{t("complaints.evidenceEmpty")}</p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {grievance.evidence.map((ev) => {
                    const ai = ev.metadata?.aiAnalysis;
                    return (
                      <li
                        key={ev.id}
                        className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-elevated p-2.5 text-xs"
                      >
                        {ev.previewDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setSelectedEvidence(ev)}
                            className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-surface"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ev.previewDataUrl}
                              alt={ev.fileName}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-fg">{ev.fileName}</p>
                          <p className="mt-0.5 text-fg-muted">
                            {ev.kind} · {ev.sizeLabel}
                          </p>
                          {ai?.verdict === "AI_GENERATED" && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text ring-1 ring-danger-ring">
                              <Bot className="h-3 w-3" aria-hidden="true" />
                              AI Generated ({ai.confidence}%)
                            </span>
                          )}
                          {ai?.verdict === "LIKELY_REAL" && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-text ring-1 ring-accent-ring">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              Authentic ({ai.confidence}%)
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-2.5 text-[11px] leading-relaxed text-fg-muted">
                {t("officerOps.evidenceDisclaimer")}
              </p>
            </div>
          </section>

          {/* Incident & Related Complaints */}
          <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Layers className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("officer.incidentRelatedTitle")}
            </h3>
            {grievance.incidentRef ? (
              <div className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-fg-secondary">
                <p>
                  {t("officer.incidentGroupLabel")}{" "}
                  <Link
                    href={`/officer/incidents/${grievance.incidentRef}`}
                    className="font-mono font-semibold text-info-text hover:underline"
                  >
                    {grievance.incidentRef}
                  </Link>
                </p>
                <p>{t("officer.incidentKeepDistinct")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {grievance.relatedIds.map((relId) => (
                    <Link
                      key={relId}
                      href={`/officer/grievances/${relId}`}
                      className="rounded-md border border-info-ring bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-info-text hover:bg-surface-elevated"
                    >
                      {relId}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
                {t("officer.incidentNone")}
              </p>
            )}
          </section>

          {/* Verification Status */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <ShieldCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
              {t("officer.feedbackVerificationTitle")}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
              {grievance.verificationStatusLabel}
            </p>
            <div className="mt-3 rounded-xl border border-dashed border-border-strong bg-surface-elevated p-3 text-[11px] leading-relaxed text-fg-muted">
              {t("officer.feedbackPlaceholderBox")}
            </div>
          </section>
        </aside>
      </div>

      {/* Full Image Evidence Modal */}
      <Dialog
        open={selectedEvidence !== null}
        onClose={() => setSelectedEvidence(null)}
        title={selectedEvidence?.fileName ?? "Evidence Preview"}
        description={
          selectedEvidence
            ? `${selectedEvidence.kind} · ${selectedEvidence.sizeLabel}${
                selectedEvidence.metadata?.width && selectedEvidence.metadata?.height
                  ? ` · ${selectedEvidence.metadata.width}×${selectedEvidence.metadata.height}px`
                  : ""
              }`
            : undefined
        }
      >
        {selectedEvidence && (
          <div className="space-y-4">
            {selectedEvidence.previewDataUrl && (
              <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedEvidence.previewDataUrl}
                  alt={selectedEvidence.fileName}
                  className="max-h-[420px] w-full object-contain"
                />
              </div>
            )}
            {selectedEvidence.metadata?.aiAnalysis && (
              <div
                className={cn(
                  "rounded-xl border p-3 text-xs",
                  selectedEvidence.metadata.aiAnalysis.verdict === "AI_GENERATED"
                    ? "border-danger-ring bg-danger-soft text-danger-text"
                    : "border-border-subtle bg-surface-elevated text-fg-secondary",
                )}
              >
                <p className="font-semibold">
                  {selectedEvidence.metadata.aiAnalysis.label} (
                  {selectedEvidence.metadata.aiAnalysis.confidence}% confidence)
                  {selectedEvidence.metadata.aiAnalysis.detectedTool
                    ? ` · ${selectedEvidence.metadata.aiAnalysis.detectedTool}`
                    : ""}
                </p>
                {selectedEvidence.metadata.aiAnalysis.signals.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    {selectedEvidence.metadata.aiAnalysis.signals.map((sig, i) => (
                      <li key={i}>{sig}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Confirmation Dialog */}
      <Dialog
        open={pendingTarget !== null}
        onClose={() => setPendingTarget(null)}
        title={t("officerOps.actionConfirmTitle")}
      >
        <p className="text-sm leading-relaxed text-fg-secondary">
          {pendingTarget
            ? t("officerOps.actionConfirmBody", {
                id: grievance.id,
                from: translateWorkflowStatus(workflowStatus, t),
                to: translateWorkflowStatus(pendingTarget, t),
              })
            : ""}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => setPendingTarget(null)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={() => void confirmTransition()}
          >
            {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {saving ? "Saving..." : t("officerOps.actionConfirmBtn")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
