"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Paperclip, ShieldCheck } from "lucide-react";
import {
  translateCitizenResponse,
  translateRequiredAction,
  translateVerificationOutcome,
  verificationOutcomeStyle,
} from "./officerLabels";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import EmptyState from "@/components/ui/EmptyState";
import { FormField, TextArea } from "@/components/ui/FormField";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { VerificationQueueItem } from "@/types/officer";

interface CommunityVerificationTableProps {
  items: VerificationQueueItem[];
}

export default function CommunityVerificationTable({ items }: CommunityVerificationTableProps) {
  const { t, locale } = useI18n();
  const [outcome, setOutcome] = useState<string>("all");
  const [reviewTarget, setReviewTarget] = useState<VerificationQueueItem | null>(null);
  const [reviewNote, setReviewNote] = useState<string>("");
  const [reviewedNotes, setReviewedNotes] = useState<Record<string, string>>({});

  const outcomeOptions = [
    { value: "all", label: t("officerOps.allOutcomes") },
    { value: "Verified by citizen", label: t("officerOps.outcomeVerified") },
    { value: "Disputed by citizen", label: t("officerOps.outcomeDisputed") },
    { value: "Awaiting response", label: t("officerOps.outcomeAwaiting") },
    { value: "Requires officer review", label: t("officerOps.outcomeReview") },
  ];

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (outcome !== "all" && item.outcome !== outcome) return false;
      return true;
    });
  }, [items, outcome]);

  const handleSaveReview = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!reviewTarget || !reviewNote.trim()) return;
    setReviewedNotes((prev) => ({ ...prev, [reviewTarget.grievanceId]: reviewNote.trim() }));
    setReviewNote("");
    setReviewTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Integrity principles */}
      <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
          <ShieldCheck className="h-4 w-4 text-info-text" aria-hidden="true" />
          {t("officerOps.verificationPrinciplesTitle")}
        </h2>
        <ul className="mt-2.5 grid grid-cols-1 gap-2 text-xs text-fg-secondary sm:grid-cols-2">
          <li>• {t("officerOps.verificationRule1")}</li>
          <li>• {t("officerOps.verificationRule2")}</li>
          <li>• {t("officerOps.verificationRule3")}</li>
          <li>• {t("officerOps.verificationRule4")}</li>
        </ul>
      </section>

      {/* Filters (global search lives in shared Officer Topbar) */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <p className="text-xs text-fg-muted">
          {t("officerOps.showingPreviewOf", { shown: filtered.length, total: items.length })}
        </p>
        <SelectFilter
          id="verif-outcome-filter"
          label={t("officerOps.colVerificationOutcome")}
          value={outcome}
          onChange={setOutcome}
          options={outcomeOptions}
          className="w-full sm:w-64"
        />
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("officer.emptyQueueTitle")}
          description={t("officer.emptyQueueDesc")}
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.colTicket")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colResolutionSummary")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colSubmittedForVerif")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colCitizenResponse")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colVerificationOutcome")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colRequiredAction")}
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    {t("officerOps.colAction")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((item) => (
                  <tr key={item.grievanceId} className="hover:bg-surface-elevated/50">
                    <td className="whitespace-nowrap px-5 py-4">
                      <Link
                        href={`/officer/grievances/${item.grievanceId}`}
                        className="font-mono text-xs font-semibold text-info-text hover:underline"
                      >
                        {item.grievanceId}
                      </Link>
                      {item.incidentRef && (
                        <p className="mt-1 font-mono text-[10px] text-fg-muted">
                          {item.incidentRef}
                        </p>
                      )}
                    </td>
                    <td className="max-w-[260px] px-5 py-4">
                      <p className="truncate font-medium text-fg">{item.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">
                        {item.resolutionSummary}
                      </p>
                      {item.hasEvidence && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-warning-text">
                          <Paperclip className="h-3 w-3" aria-hidden="true" />
                          {t("officerOps.evidenceDisclaimer")}
                        </span>
                      )}
                      {reviewedNotes[item.grievanceId] && (
                        <p className="mt-1.5 rounded bg-accent-soft px-2 py-1 text-[11px] text-accent-text">
                          {t("officerOps.reviewRecordedBadge")}: {reviewedNotes[item.grievanceId]}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {formatDate(item.submittedForVerificationOn, locale)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {translateCitizenResponse(item.citizenResponseStatus, t)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          verificationOutcomeStyle(item.outcome),
                        )}
                      >
                        {translateVerificationOutcome(item.outcome, t)}
                      </span>
                    </td>
                    <td className="max-w-[180px] px-5 py-4 text-xs text-fg-secondary">
                      {translateRequiredAction(item.requiredAction, t)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setReviewTarget(item);
                            setReviewNote(reviewedNotes[item.grievanceId] ?? "");
                          }}
                        >
                          {t("officerOps.reviewActionBtn")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-border-subtle md:hidden">
            {filtered.map((item) => (
              <li key={item.grievanceId} className="space-y-2.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/officer/grievances/${item.grievanceId}`}
                    className="font-mono text-xs font-semibold text-info-text"
                  >
                    {item.grievanceId}
                  </Link>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                      verificationOutcomeStyle(item.outcome),
                    )}
                  >
                    {translateVerificationOutcome(item.outcome, t)}
                  </span>
                </div>
                <p className="text-sm font-medium text-fg">{item.title}</p>
                <p className="text-xs text-fg-muted">{item.resolutionSummary}</p>
                <p className="text-xs text-fg-secondary">
                  {translateCitizenResponse(item.citizenResponseStatus, t)} ·{" "}
                  {translateRequiredAction(item.requiredAction, t)}
                </p>
                {reviewedNotes[item.grievanceId] && (
                  <p className="rounded bg-accent-soft px-2.5 py-1.5 text-[11px] text-accent-text">
                    {t("officerOps.reviewRecordedBadge")}: {reviewedNotes[item.grievanceId]}
                  </p>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setReviewTarget(item);
                    setReviewNote(reviewedNotes[item.grievanceId] ?? "");
                  }}
                >
                  {t("officerOps.reviewActionBtn")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Dialog
        open={reviewTarget !== null}
        onClose={() => setReviewTarget(null)}
        title={t("officerOps.reviewDialogTitle")}
      >
        <form onSubmit={handleSaveReview} className="space-y-4">
          <p className="text-xs leading-relaxed text-fg-secondary">
            {reviewTarget
              ? t("officerOps.reviewDialogBody", { id: reviewTarget.grievanceId })
              : ""}
          </p>
          <FormField id="verif-review-note" label={t("officerOps.reviewNoteLabel")}>
            <TextArea
              id="verif-review-note"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={3}
              placeholder={t("officer.notesPlaceholder")}
            />
          </FormField>
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => setReviewTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!reviewNote.trim()}>
              {t("officerOps.reviewSaveBtn")}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
