"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CopyCheck,
  FileSearch,
  LoaderCircle,
  Lock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Button from "@/components/ui/Button";
import type { OfficerAiSuggestion } from "@/backend/services/officerSuggestionService";
import { useI18n } from "@/i18n/provider";
import {
  localizePolicySubcategory,
  localizeTaluka,
} from "@/i18n/policyLabels";
import { cn, formatDate } from "@/lib/format";

export interface SerializedOfficerPolicyState {
  policyVersion: string;
  categoryId: string;
  taluka: string;
  departmentId: string;
  departmentName: string;
  assignee: string;
  slaDays: number;
  dueAt: string;
  needsHumanReview: boolean;
  reviewReason: string | null;
  sensitive: boolean;
  identityHiding: boolean;
  autoResolutionAllowed: boolean;
  escalationLevel: number;
  evidenceMode: string | null;
  missingOrInvalidFields: string[];
}

export interface SerializedSimilarCase {
  rank: number;
  grievanceId: string;
  categoryId: string;
  category: string;
  subcategory: string;
  cosineDistance: number;
  similarityScore: number;
  status: string;
  broadLocationTaluka: string;
  broadLocationLocality: string;
  complaintText: string;
  resolutionText: string | null;
  masked: boolean;
  requiresHumanReview: boolean;
}

export interface SerializedDuplicateSuggestion {
  id: string;
  candidateComplaintId: string;
  candidateTicketCode: string;
  candidateTitle: string;
  candidateStatus: string;
  candidateCategory: string;
  candidateWard: string;
  similarityScore: number;
  areaKey: string;
  timeWindowDays: number;
  daysApart: number;
  status: string;
  masked: boolean;
  reason: string;
}

export interface SerializedOfficerIntelligence {
  policyState: SerializedOfficerPolicyState | null;
  similarCases: SerializedSimilarCase[];
  duplicateSuggestions: SerializedDuplicateSuggestion[];
  lastAiSuggestion: OfficerAiSuggestion | null;
}

interface OfficerIntelligencePanelProps {
  grievanceId: string;
  intelligence: SerializedOfficerIntelligence;
}

function sentimentBadgeClass(sentiment: OfficerAiSuggestion["sentiment"]): string {
  switch (sentiment) {
    case "urgent":
    case "distressed":
      return "border-danger-ring bg-danger-soft text-danger-text";
    case "frustrated":
      return "border-warning-ring bg-warning-soft text-warning-text";
    case "concerned":
      return "border-info-ring bg-info-soft text-info-text";
    default:
      return "border-accent-ring bg-accent-soft text-accent-text";
  }
}

export default function OfficerIntelligencePanel({
  grievanceId,
  intelligence,
}: OfficerIntelligencePanelProps) {
  const { t, locale } = useI18n();
  const { policyState, similarCases, duplicateSuggestions } = intelligence;

  const [suggestion, setSuggestion] = useState<OfficerAiSuggestion | null>(
    intelligence.lastAiSuggestion,
  );
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGenerate = async (): Promise<void> => {
    if (generating) return;
    setGenerating(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/officer/grievances/${encodeURIComponent(grievanceId)}/ai-suggestion`,
        {
          method: "POST",
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        suggestion?: OfficerAiSuggestion;
        error?: string;
        errorCode?: string;
      };
      if (!res.ok || !data.suggestion) {
        if (res.status === 429 || data.errorCode === "RATE_LIMITED_429") {
          setErrorMessage(t("officerOps.aiErrRateLimited"));
        } else if (res.status === 503 || data.errorCode === "AI_NOT_CONFIGURED") {
          setErrorMessage(t("officerOps.aiErrNotConfigured"));
        } else {
          setErrorMessage(data.error || t("officerOps.aiErrUnavailable"));
        }
        return;
      }
      setSuggestion(data.suggestion);
    } catch {
      setErrorMessage(t("officerOps.aiErrUnavailable"));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Active Policy Evaluation Card */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-accent-text" aria-hidden="true" />
            <h3 className="text-base font-semibold text-fg">
              {t("officerOps.intelPolicyTitle")}
            </h3>
          </div>
          {policyState && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-0.5 font-mono text-[11px] font-semibold text-fg-secondary">
                {policyState.policyVersion}
              </span>
              {policyState.needsHumanReview && (
                <span className="inline-flex items-center gap-1 rounded-full border border-warning-ring bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning-text">
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  {t("officerOps.intelHumanReviewBadge")}
                </span>
              )}
              {(policyState.sensitive || policyState.identityHiding) && (
                <span className="inline-flex items-center gap-1 rounded-full border border-danger-ring bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger-text">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {t("officerOps.intelProtectedBadge")}
                </span>
              )}
            </div>
          )}
        </div>

        {!policyState ? (
          <p className="mt-3 text-xs text-fg-muted">{t("officerOps.intelPolicyMissing")}</p>
        ) : (
          <div className="mt-4 space-y-4">
            <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="font-medium text-fg-muted">{t("complaints.departmentLabel")}</dt>
                <dd className="mt-1 text-sm font-medium text-fg">
                  {policyState.departmentName}{" "}
                  <span className="font-mono text-xs text-fg-muted">
                    ({policyState.departmentId})
                  </span>
                </dd>
              </div>
              <div>
                <dt className="font-medium text-fg-muted">{t("officerOps.intelDueDateLabel")}</dt>
                <dd className="mt-1 text-sm font-medium text-fg">
                  {formatDate(policyState.dueAt.slice(0, 10), locale)}{" "}
                  <span className="text-xs font-normal text-fg-muted">
                    ({policyState.slaDays}d)
                  </span>
                </dd>
              </div>
              <div>
                <dt className="font-medium text-fg-muted">{t("officerOps.intelCategoryTaluka")}</dt>
                <dd className="mt-1 text-sm text-fg-secondary">
                  <span className="font-mono text-xs text-fg">{policyState.categoryId}</span>
                  {localizePolicySubcategory(policyState.categoryId, "", locale)
                    ? ` (${localizePolicySubcategory(policyState.categoryId, "", locale)})`
                    : ""}
                  {" · "}
                  <span>{localizeTaluka(policyState.taluka, locale)}</span>
                </dd>
              </div>
              <div>
                <dt className="font-medium text-fg-muted">{t("officerOps.intelEscalationLabel")}</dt>
                <dd className="mt-1 text-sm text-fg-secondary">
                  L{policyState.escalationLevel}
                  {policyState.evidenceMode ? ` · ${policyState.evidenceMode}` : ""}
                </dd>
              </div>
            </dl>

            {policyState.reviewReason && (
              <div
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed",
                  policyState.needsHumanReview
                    ? "border-warning-ring bg-warning-soft text-warning-text"
                    : "border-border-subtle bg-surface-elevated text-fg-secondary",
                )}
              >
                <span className="font-semibold">{t("officerOps.intelReviewReasonLabel")}: </span>
                {policyState.reviewReason}
              </div>
            )}

            {policyState.missingOrInvalidFields.length > 0 && (
              <p className="text-xs text-warning-text">
                {t("officerOps.intelMissingFields")}:{" "}
                <span className="font-mono">{policyState.missingOrInvalidFields.join(", ")}</span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* AI Officer Suggestion Card */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
              <Sparkles className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("officerOps.aiSuggestionTitle")}
            </h3>
            <p className="mt-0.5 text-xs text-fg-muted">
              {t("officerOps.aiSuggestionDisclaimer")}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={generating}
            aria-busy={generating}
            onClick={() => void handleGenerate()}
          >
            {generating ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            {generating
              ? t("officerOps.aiGeneratingBtn")
              : suggestion
                ? t("officerOps.aiRegenerateBtn")
                : t("officerOps.aiGenerateBtn")}
          </Button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        )}

        {!suggestion ? (
          <p className="mt-4 text-xs text-fg-muted">{t("officerOps.aiEmptyState")}</p>
        ) : (
          <div className="mt-4 space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 font-semibold capitalize",
                  sentimentBadgeClass(suggestion.sentiment),
                )}
              >
                {t("officerOps.aiSentimentLabel")}: {suggestion.sentiment}
              </span>
              <span className="rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-0.5 font-mono text-fg-secondary">
                {t("officerOps.aiConfidenceLabel")}: {Math.round(suggestion.confidence * 100)}%
              </span>
              {suggestion.weakEvidence && (
                <span className="inline-flex items-center gap-1 rounded-full border border-warning-ring bg-warning-soft px-2.5 py-0.5 font-semibold text-warning-text">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {t("officerOps.aiWeakEvidenceBadge")}
                </span>
              )}
              {suggestion.withheldSensitive && (
                <span className="inline-flex items-center gap-1 rounded-full border border-danger-ring bg-danger-soft px-2.5 py-0.5 font-semibold text-danger-text">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {t("officerOps.intelProtectedBadge")}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {t("officerOps.aiSummaryLabel")}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-fg">{suggestion.summary}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {t("officerOps.aiStepsLabel")}
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-fg-secondary">
                {suggestion.suggestedSteps.map((step, idx) => (
                  <li key={`${idx}-${step.slice(0, 16)}`}>{step}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 border-t border-border-subtle pt-3 text-xs">
              <p className="text-fg-secondary">
                <span className="font-semibold text-fg">{t("officerOps.aiEvidenceLabel")}: </span>
                {suggestion.evidenceNote}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-fg">{t("officerOps.aiCitationsLabel")}:</span>
                {suggestion.citedGrievanceIds.length === 0 ? (
                  <span className="text-fg-muted">{t("officerOps.aiNoCitations")}</span>
                ) : (
                  suggestion.citedGrievanceIds.map((cid) => (
                    <span
                      key={cid}
                      className="rounded-md border border-info-ring bg-info-soft px-2 py-0.5 font-mono font-semibold text-info-text"
                    >
                      {cid}
                    </span>
                  ))
                )}
              </div>
              <p className="text-[11px] text-fg-muted">
                {suggestion.model ? `${suggestion.model} · ` : ""}
                {formatDate(suggestion.generatedAt.slice(0, 10), locale)} ·{" "}
                {t("officerOps.aiAdvisoryFooter")}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Top 5 Similar Historical Cases */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
          <FileSearch className="h-4 w-4 text-info-text" aria-hidden="true" />
          <h3 className="text-base font-semibold text-fg">
            {t("officerOps.intelSimilarTitle")}
          </h3>
        </div>

        {similarCases.length === 0 ? (
          <p className="mt-3 text-xs text-fg-muted">{t("officerOps.intelSimilarEmpty")}</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {similarCases.map((sc) => (
              <li
                key={`${sc.rank}-${sc.grievanceId}`}
                className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-info-text">
                      #{sc.rank} · {sc.grievanceId}
                    </span>
                    <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-fg-secondary">
                      {sc.categoryId}
                    </span>
                    <span className="text-fg-secondary">
                      {localizePolicySubcategory(sc.categoryId, sc.subcategory, locale)}
                    </span>
                    <span className="text-fg-muted">
                      {localizeTaluka(sc.broadLocationTaluka, locale)}
                    </span>
                    <span className="text-fg-muted">{sc.status}</span>
                    {sc.masked && (
                      <span className="inline-flex items-center gap-1 rounded bg-danger-soft px-1.5 py-0.5 font-semibold text-danger-text">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        {t("officerOps.intelMaskedBadge")}
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-semibold text-accent-text">
                    {Math.round(sc.similarityScore * 100)}%
                  </span>
                </div>
                <p className="mt-2 leading-relaxed text-fg">{sc.complaintText}</p>
                <p className="mt-1.5 leading-relaxed text-fg-secondary">
                  <span className="font-semibold text-fg-muted">
                    {t("officerOps.intelResolutionLabel")}:{" "}
                  </span>
                  {sc.resolutionText ?? t("officerOps.intelNotResolved")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Duplicate Suggestions (Suggest Only — Never Merge) */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="border-b border-border-subtle pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
            <CopyCheck className="h-4 w-4 text-warning-solid" aria-hidden="true" />
            {t("officerOps.intelDuplicatesTitle")}
          </h3>
          <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.intelDuplicatesNote")}</p>
        </div>

        {duplicateSuggestions.length === 0 ? (
          <p className="mt-3 text-xs text-fg-muted">{t("officerOps.intelDuplicatesEmpty")}</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {duplicateSuggestions.map((dup) => (
              <li
                key={dup.id}
                className="rounded-xl border border-warning-ring/60 bg-warning-soft/40 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/officer/grievances/${encodeURIComponent(dup.candidateComplaintId)}`}
                      className="font-mono font-semibold text-info-text underline-offset-2 hover:underline"
                    >
                      {dup.candidateComplaintId}
                    </Link>
                    <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-fg-secondary">
                      {dup.status}
                    </span>
                    {dup.masked && (
                      <span className="rounded bg-danger-soft px-1.5 py-0.5 font-semibold text-danger-text">
                        {t("officerOps.intelMaskedBadge")}
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-semibold text-warning-text">
                    {Math.round(dup.similarityScore * 100)}%
                  </span>
                </div>
                <p className="mt-1.5 font-medium text-fg">{dup.candidateTitle}</p>
                <p className="mt-1 text-fg-secondary">{dup.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
