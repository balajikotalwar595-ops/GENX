"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardPen,
  Layers,
  MapPin,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import OfficerWorkflowTimeline from "./OfficerWorkflowTimeline";
import { translateWorkflowStatus, workflowStatusStyle } from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import MockDataBanner from "@/components/ui/MockDataBanner";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { FormField, TextArea } from "@/components/ui/FormField";
import LocationPreviewMap from "@/components/citizen/LocationPreviewMap";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem, OfficerWorkflowStatus } from "@/types/officer";

interface OfficerCaseDetailViewProps {
  grievance: OfficerGrievanceItem;
}

export default function OfficerCaseDetailView({ grievance }: OfficerCaseDetailViewProps) {
  const { t, tCategory, locale } = useI18n();

  const [workflowStatus, setWorkflowStatus] = useState<OfficerWorkflowStatus>(
    grievance.workflowStatus,
  );
  const [notes, setNotes] = useState<string[]>(grievance.resolutionNotesDraft);
  const [noteDraft, setNoteDraft] = useState<string>("");
  const [actionLog, setActionLog] = useState<string[]>([]);
  const [pendingTarget, setPendingTarget] = useState<OfficerWorkflowStatus | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const isTerminal = workflowStatus === "Resolved" || workflowStatus === "Rejected";
  const isVerifiedInMock = grievance.verificationOutcome === "Verified by citizen";
  const hasChanges =
    workflowStatus !== grievance.workflowStatus ||
    notes.length !== grievance.resolutionNotesDraft.length ||
    actionLog.length > 0;

  const handleAddNote = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleaned = noteDraft.trim();
    if (!cleaned) return;
    setNotes((prev) => [cleaned, ...prev]);
    setNoteDraft("");
    setNoteError(null);
  };

  const requestTransition = (target: OfficerWorkflowStatus): void => {
    setNoteError(null);
    if (target === "Awaiting Verification" && notes.length === 0) {
      setNoteError(t("officerOps.actionNoteRequired"));
      return;
    }
    setPendingTarget(target);
  };

  const confirmTransition = (): void => {
    if (!pendingTarget) return;
    const fromLabel = translateWorkflowStatus(workflowStatus, t);
    const toLabel = translateWorkflowStatus(pendingTarget, t);
    setWorkflowStatus(pendingTarget);
    setActionLog((prev) => [
      t("officerOps.actionHistoryEntry", { from: fromLabel, to: toLabel }),
      ...prev,
    ]);
    setPendingTarget(null);
  };

  const resetPreview = (): void => {
    setWorkflowStatus(grievance.workflowStatus);
    setNotes(grievance.resolutionNotesDraft);
    setNoteDraft("");
    setActionLog([]);
    setNoteError(null);
    setPendingTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href="/officer/grievances" variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("officer.backToQueue")}
        </Button>
        {hasChanges && (
          <Button type="button" variant="ghost" size="sm" onClick={resetPreview}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("officerOps.actionResetPreview")}
          </Button>
        )}
      </div>

      <MockDataBanner titleKey="officer.bannerCaseTitle" messageKey="officer.bannerCase" />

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
                      disabled={!isVerifiedInMock}
                      onClick={() => requestTransition("Resolved")}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {t("officerOps.actionMarkResolved")}
                    </Button>
                  )}
                </div>

                {workflowStatus === "Awaiting Verification" && !isVerifiedInMock && (
                  <p className="text-xs text-warning-text">{t("officerOps.actionBlockedNote")}</p>
                )}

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
              <span className="rounded-full border border-warning-ring bg-warning-soft px-2.5 py-0.5 text-[11px] font-medium text-warning-text">
                {t("officer.notesNotPersisted")}
              </span>
            </div>

            <form onSubmit={handleAddNote} className="mt-4 space-y-3">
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
                  placeholder={t("officer.notesPlaceholder")}
                />
              </FormField>
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={!noteDraft.trim()}>
                  {t("officer.notesAddBtn")}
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
                  {grievance.evidence.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-xl border border-border-subtle bg-surface-elevated p-3 text-xs"
                    >
                      <p className="truncate font-medium text-fg">{ev.fileName}</p>
                      <p className="mt-0.5 text-fg-muted">
                        {ev.kind} · {ev.sizeLabel}
                      </p>
                    </li>
                  ))}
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
          <Button variant="secondary" size="sm" onClick={() => setPendingTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={confirmTransition}>
            {t("officerOps.actionConfirmBtn")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
