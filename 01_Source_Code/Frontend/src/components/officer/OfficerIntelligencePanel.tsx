"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  CopyCheck,
  FileSearch,
  Layers,
  LoaderCircle,
  Lock,
  MessageSquareText,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Webhook,
  X,
} from "lucide-react";
import Button from "@/components/ui/Button";
import type { ToolActionOutcome } from "@/backend/services/agentPolicyGuard";
import type { OfficerAiSuggestion } from "@/backend/services/officerSuggestionService";
import { useI18n } from "@/i18n/provider";
import { localizePolicySubcategory, localizeTaluka } from "@/i18n/policyLabels";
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
  demoTimeOffsetHours: number;
  slaReminderSentAt: string | null;
  requiresHumanIntervention: boolean;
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
  candidateSubmittedOn?: string;
  similarityScore: number;
  areaKey: string;
  timeWindowDays: number;
  daysApart: number;
  status: string;
  incidentId?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  masked: boolean;
  reason: string;
}

export interface SerializedLinkedIncident {
  incidentId: string;
  title: string;
  status: string;
  sensitive: boolean;
  linkedComplaintIds: string[];
}

export interface SerializedMockWebhook {
  id: string;
  departmentId: string;
  departmentName: string;
  mockWebhookId: string;
  eventType: string;
  status: string;
  traceId: string;
  createdAt: string;
}

export interface SerializedAuditEntry {
  id: string;
  actor: string;
  action: string;
  model: string | null;
  reasoning: string;
  traceId: string;
  createdAt: string;
}

export interface SerializedOfficerIntelligence {
  policyState: SerializedOfficerPolicyState | null;
  similarCases: SerializedSimilarCase[];
  duplicateSuggestions: SerializedDuplicateSuggestion[];
  incidents: SerializedLinkedIncident[];
  mockWebhooks: SerializedMockWebhook[];
  auditLogs: SerializedAuditEntry[];
  lastAiSuggestion: OfficerAiSuggestion | null;
}

interface OfficerIntelligencePanelProps {
  grievanceId: string;
  intelligence: SerializedOfficerIntelligence;
}

export default function OfficerIntelligencePanel({
  grievanceId,
  intelligence,
}: OfficerIntelligencePanelProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { policyState, similarCases, duplicateSuggestions, incidents, mockWebhooks, auditLogs } =
    intelligence;

  const [suggestion, setSuggestion] = useState<OfficerAiSuggestion | null>(
    intelligence.lastAiSuggestion,
  );
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [agentRunning, setAgentRunning] = useState<boolean>(false);
  const [demoBusy, setDemoBusy] = useState<boolean>(false);
  const [agentSummary, setAgentSummary] = useState<string | null>(null);
  const [agentResults, setAgentResults] = useState<ToolActionOutcome[]>([]);
  const [agentError, setAgentError] = useState<string | null>(null);

  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [dupError, setDupError] = useState<string | null>(null);

  const [similarOpen, setSimilarOpen] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [logsOpen, setLogsOpen] = useState<boolean>(false);

  const highestMatchPercent =
    duplicateSuggestions.length > 0
      ? Math.round(Math.max(...duplicateSuggestions.map((d) => d.similarityScore)) * 100)
      : null;

  const handleGenerate = async (): Promise<void> => {
    if (generating) return;
    setGenerating(true);
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/officer/grievances/${encodeURIComponent(grievanceId)}/ai-suggestion`,
        { method: "POST" },
      );
      const data = (await res.json().catch(() => ({}))) as {
        suggestion?: OfficerAiSuggestion;
        error?: string;
      };
      if (!res.ok || !data.suggestion) {
        setErrorMessage(data.error || t("officerOps.aiErrUnavailable"));
        return;
      }
      setSuggestion(data.suggestion);
    } catch {
      setErrorMessage(t("officerOps.aiErrUnavailable"));
    } finally {
      setGenerating(false);
    }
  };

  const handleRunAgent = async (): Promise<void> => {
    if (agentRunning) return;
    setAgentRunning(true);
    setAgentError(null);
    try {
      const res = await fetch(
        `/api/officer/grievances/${encodeURIComponent(grievanceId)}/agent-actions`,
        { method: "POST" },
      );
      const data = (await res.json().catch(() => ({}))) as {
        summary?: string;
        toolResults?: ToolActionOutcome[];
        error?: string;
      };
      if (!res.ok || !data.toolResults) {
        setAgentError(data.error || t("officerOps.agentErrUnavailable"));
        return;
      }
      setAgentSummary(data.summary ?? null);
      setAgentResults(data.toolResults);
      router.refresh();
    } catch {
      setAgentError(t("officerOps.agentErrUnavailable"));
    } finally {
      setAgentRunning(false);
    }
  };

  const handleDemoTime = async (advanceHours: number, reset = false): Promise<void> => {
    if (demoBusy) return;
    setDemoBusy(true);
    setAgentError(null);
    try {
      const res = await fetch(
        `/api/officer/grievances/${encodeURIComponent(grievanceId)}/demo-time`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ advanceHours, reset }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        actions?: ToolActionOutcome[];
        demoTimeOffsetHours?: number;
        error?: string;
      };
      if (!res.ok) {
        setAgentError(data.error || t("officerOps.agentErrUnavailable"));
        return;
      }
      setAgentResults(data.actions ?? []);
      setAgentSummary(
        reset
          ? t("officerOps.demoResetDone")
          : t("officerOps.demoAdvancedDone", { hours: String(data.demoTimeOffsetHours ?? 0) }),
      );
      router.refresh();
    } catch {
      setAgentError(t("officerOps.agentErrUnavailable"));
    } finally {
      setDemoBusy(false);
    }
  };

  const handleDuplicateDecision = async (
    suggestionId: string,
    decision: "approve" | "reject",
  ): Promise<void> => {
    setDecidingId(suggestionId);
    setDupError(null);
    try {
      const res = await fetch(
        `/api/officer/duplicates/${encodeURIComponent(suggestionId)}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDupError(data.error || t("officerOps.dupDecisionErr"));
        return;
      }
      router.refresh();
    } catch {
      setDupError(t("officerOps.dupDecisionErr"));
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Policy Overview */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-fg">
              {t("officerOps.intelPolicyTitle")}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {policyState && (
              <span className="rounded-full border border-border-subtle bg-surface-elevated px-3 py-1 font-mono text-xs font-semibold text-fg-secondary">
                {policyState.policyVersion}
              </span>
            )}
            {(policyState?.sensitive || policyState?.identityHiding) && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-danger-ring bg-danger-soft px-3 py-1 text-xs font-semibold text-danger-text">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {t("officerOps.intelProtectedBadge")}
              </span>
            )}
            {policyState?.needsHumanReview && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning-ring bg-warning-soft px-3 py-1 text-xs font-semibold text-warning-text">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {t("officerOps.intelHumanReviewBadge")}
              </span>
            )}
            <Link
              href={`/officer/assistant?caseId=${encodeURIComponent(grievanceId)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-info-ring bg-info-soft px-3 text-sm font-medium text-info-text transition-colors hover:opacity-90"
            >
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
              {t("officerUx.askAssistantBtn")}
            </Link>
          </div>
        </div>

        {!policyState ? (
          <p className="mt-4 text-sm text-fg-muted">{t("officerOps.intelPolicyMissing")}</p>
        ) : (
          <div className="mt-5 space-y-4">
            <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-fg-muted">
                  {t("complaints.departmentLabel")}
                </dt>
                <dd className="mt-1.5 text-sm font-semibold text-fg">
                  {policyState.departmentName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-fg-muted">
                  {t("officerOps.intelDueDateLabel")}
                </dt>
                <dd className="mt-1.5 text-sm font-semibold text-fg">
                  {formatDate(policyState.dueAt.slice(0, 10), locale)}{" "}
                  <span className="font-normal text-fg-muted">({policyState.slaDays}d)</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-fg-muted">
                  {t("officerOps.intelCategoryTaluka")}
                </dt>
                <dd className="mt-1.5 text-sm text-fg">
                  {localizePolicySubcategory(policyState.categoryId, policyState.categoryId, locale)}{" "}
                  · {localizeTaluka(policyState.taluka, locale)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-fg-muted">
                  {t("officerOps.intelEscalationLabel")}
                </dt>
                <dd className="mt-1.5 text-sm font-semibold text-fg">
                  Level {policyState.escalationLevel}
                  {policyState.demoTimeOffsetHours > 0
                    ? ` · +${policyState.demoTimeOffsetHours}h`
                    : ""}
                </dd>
              </div>
            </dl>

            {policyState.reviewReason && (
              <div
                className={cn(
                  "rounded-xl border px-4 py-3 text-sm leading-relaxed",
                  policyState.needsHumanReview
                    ? "border-warning-ring bg-warning-soft text-warning-text"
                    : "border-border-subtle bg-surface-elevated text-fg-secondary",
                )}
              >
                {policyState.reviewReason}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Collapsible Similar & Linked Complaints Accordion (with Match %) */}
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <button
          type="button"
          aria-expanded={similarOpen}
          onClick={() => setSimilarOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-surface-elevated/60"
        >
          <div className="flex min-w-0 items-center gap-3">
            <CopyCheck className="h-5 w-5 shrink-0 text-warning-solid" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-semibold text-fg">
                {t("officerUx.similarGroupTitle", { count: duplicateSuggestions.length })}
              </h3>
              {incidents.length > 0 && (
                <p className="mt-0.5 text-sm text-fg-secondary">
                  {t("officerUx.linkedIncidentBadge", {
                    id: incidents.map((i) => i.incidentId).join(", "),
                  })}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {highestMatchPercent !== null && (
              <span className="rounded-full border border-warning-ring bg-warning-soft px-3 py-1 font-mono text-xs font-semibold text-warning-text">
                {highestMatchPercent}% {t("officerUx.matchLabel")}
              </span>
            )}
            <ChevronDown
              className={cn(
                "h-5 w-5 text-fg-muted transition-transform duration-200",
                similarOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </div>
        </button>

        {similarOpen && (
          <div className="space-y-4 border-t border-border-subtle px-6 py-5">
            {dupError && (
              <p
                role="alert"
                className="rounded-xl border border-danger-ring bg-danger-soft px-4 py-3 text-sm text-danger-text"
              >
                {dupError}
              </p>
            )}

            {duplicateSuggestions.length === 0 ? (
              <p className="text-sm text-fg-muted">{t("officerOps.intelDuplicatesEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {duplicateSuggestions.map((dup) => (
                  <li key={dup.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          href={`/officer/grievances/${encodeURIComponent(dup.candidateComplaintId)}`}
                          className="font-mono text-sm font-semibold text-info-text hover:underline"
                        >
                          {dup.candidateComplaintId}
                        </Link>
                        <span className="rounded-full bg-surface-elevated px-2.5 py-0.5 text-xs font-medium text-fg-secondary">
                          {dup.candidateStatus}
                        </span>
                        {dup.candidateSubmittedOn && (
                          <span className="text-xs text-fg-muted">
                            {formatDate(dup.candidateSubmittedOn, locale)}
                          </span>
                        )}
                        {dup.masked && (
                          <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger-text">
                            {t("officerOps.intelMaskedBadge")}
                          </span>
                        )}
                      </div>
                      <span className="rounded-full bg-warning-soft px-3 py-1 font-mono text-xs font-semibold text-warning-text">
                        {Math.round(dup.similarityScore * 100)}% {t("officerUx.matchLabel")}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-fg">{dup.candidateTitle}</p>

                    {dup.incidentId && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-info-text">
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        {dup.incidentId}
                      </p>
                    )}

                    {dup.status === "SUGGESTED" && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={decidingId === dup.id}
                          onClick={() => void handleDuplicateDecision(dup.id, "approve")}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          {t("officerOps.dupApproveBtn")}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={decidingId === dup.id}
                          onClick={() => void handleDuplicateDecision(dup.id, "reject")}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          {t("officerOps.dupRejectBtn")}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* AI Suggestion & Agent Actions */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-info-text" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-fg">
              {t("officerOps.aiSuggestionTitle")}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={agentRunning}
              onClick={() => void handleRunAgent()}
            >
              {agentRunning ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Bot className="h-4 w-4" aria-hidden="true" />
              )}
              {agentRunning ? t("officerOps.agentRunningBtn") : t("officerOps.agentRunBtn")}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={generating}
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
        </div>

        {(errorMessage || agentError) && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-danger-ring bg-danger-soft px-4 py-3 text-sm text-danger-text"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{errorMessage ?? agentError}</p>
          </div>
        )}

        {agentSummary && (
          <div className="mt-4 rounded-xl border border-info-ring bg-info-soft px-4 py-3 font-serif text-sm leading-relaxed text-info-text">
            {agentSummary}
          </div>
        )}

        {agentResults.length > 0 && (
          <ul className="mt-3 space-y-2 text-sm">
            {agentResults.map((res, idx) => {
              const emailStatus =
                typeof res.data?.emailStatus === "string" ? res.data.emailStatus : null;
              const emailError =
                typeof res.data?.emailError === "string" ? res.data.emailError : undefined;
              const emailPill =
                emailStatus === "LIVE_SENT"
                  ? { label: t("officerUx.emailSent"), className: "bg-accent-soft text-accent-text" }
                  : emailStatus === "SKIPPED_POLICY"
                    ? {
                        label: t("officerUx.emailSkippedPolicy"),
                        className: "bg-warning-soft text-warning-text",
                      }
                    : emailStatus === "FAILED"
                      ? {
                          label: t("officerUx.emailFailed"),
                          className: "bg-danger-soft text-danger-text",
                        }
                      : emailStatus === "NOT_CONFIGURED"
                        ? {
                            label: t("officerUx.emailNotConfigured"),
                            className: "border border-border-subtle bg-surface text-fg-muted",
                          }
                        : null;

              return (
                <li
                  key={`${idx}-${res.toolName}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-elevated px-4 py-2.5"
                >
                  <span className="text-fg-secondary">
                    <span className="font-mono text-xs font-semibold text-fg">{res.toolName}</span>{" "}
                    — <span className="font-serif">{res.summary}</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {emailPill && (
                      <span
                        title={emailError}
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          emailPill.className,
                        )}
                      >
                        {emailPill.label}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        res.allowed
                          ? "bg-accent-soft text-accent-text"
                          : "bg-warning-soft text-warning-text",
                      )}
                    >
                      {res.allowed ? t("officerOps.agentAllowed") : t("officerOps.agentBlocked")}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {suggestion ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
              <p className="font-serif text-base leading-relaxed text-fg">{suggestion.summary}</p>
            </div>
            <ul className="list-disc space-y-1.5 pl-6 font-serif text-sm leading-relaxed text-fg-secondary">
              {suggestion.suggestedSteps.map((step, idx) => (
                <li key={`${idx}-${step.slice(0, 12)}`}>{step}</li>
              ))}
            </ul>
            {suggestion.citedGrievanceIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="font-semibold text-fg">{t("officerOps.aiCitationsLabel")}:</span>
                {suggestion.citedGrievanceIds.map((cid) => (
                  <span
                    key={cid}
                    className="rounded-md border border-info-ring bg-info-soft px-2.5 py-0.5 font-mono font-semibold text-info-text"
                  >
                    {cid}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-fg-muted">{t("officerOps.aiEmptyState")}</p>
        )}

        {policyState && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
            <span className="mr-1 text-xs font-medium text-fg-muted">
              {t("officerOps.demoClockLabel")}:
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={demoBusy}
              onClick={() => void handleDemoTime(24)}
            >
              +24h
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={demoBusy}
              onClick={() => void handleDemoTime(120)}
            >
              +5d
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={demoBusy || policyState.demoTimeOffsetHours === 0}
              onClick={() => void handleDemoTime(0, true)}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t("officerOps.demoResetBtn")}
            </Button>
          </div>
        )}
      </section>

      {/* Collapsible Historical RAG Matches */}
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <button
          type="button"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-surface-elevated/60"
        >
          <div className="flex items-center gap-2.5">
            <FileSearch className="h-5 w-5 text-info-text" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-fg">
              {t("officerOps.intelSimilarTitle")} ({similarCases.length})
            </h3>
          </div>
          <ChevronDown
            className={cn(
              "h-5 w-5 text-fg-muted transition-transform duration-200",
              historyOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>

        {historyOpen && (
          <div className="border-t border-border-subtle px-6 py-5">
            {similarCases.length === 0 ? (
              <p className="text-sm text-fg-muted">{t("officerOps.intelSimilarEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {similarCases.map((sc) => (
                  <li key={`${sc.rank}-${sc.grievanceId}`} className="space-y-2 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-info-text">
                        #{sc.rank} · {sc.grievanceId}
                      </span>
                      <span className="rounded-full bg-info-soft px-3 py-0.5 font-mono text-xs font-semibold text-info-text">
                        {Math.round(sc.similarityScore * 100)}% {t("officerUx.matchLabel")}
                      </span>
                    </div>
                    <p className="font-serif text-sm leading-relaxed text-fg">{sc.complaintText}</p>
                    {sc.resolutionText && (
                      <p className="font-serif text-sm text-fg-secondary">
                        {sc.resolutionText}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Collapsible Webhook & Audit Log (minimized by default to avoid clutter) */}
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <button
          type="button"
          aria-expanded={logsOpen}
          onClick={() => setLogsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-surface-elevated/60"
        >
          <div className="flex items-center gap-2.5">
            <Webhook className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-fg">
              {t("officerUx.webhooksAuditTitle")} ({mockWebhooks.length + auditLogs.length})
            </h3>
          </div>
          <ChevronDown
            className={cn(
              "h-5 w-5 text-fg-muted transition-transform duration-200",
              logsOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>

        {logsOpen && (
          <div className="grid grid-cols-1 gap-6 border-t border-border-subtle px-6 py-5 lg:grid-cols-2">
            <div>
              <h4 className="font-serif text-base font-semibold text-fg">
                {t("officerOps.mockWebhooksTitle")}
              </h4>
              {mockWebhooks.length === 0 ? (
                <p className="mt-2 text-sm text-fg-muted">{t("officerOps.mockWebhooksEmpty")}</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {mockWebhooks.map((w) => (
                    <li
                      key={w.id}
                      className="rounded-xl border border-border-subtle bg-surface-elevated p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-fg">
                          {w.mockWebhookId}
                        </span>
                        <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-fg-secondary">
                          {w.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-fg-muted">{w.eventType}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="font-serif text-base font-semibold text-fg">
                {t("officerOps.auditTrailTitle")}
              </h4>
              {auditLogs.length === 0 ? (
                <p className="mt-2 text-sm text-fg-muted">{t("officerOps.auditTrailEmpty")}</p>
              ) : (
                <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1 text-sm">
                  {auditLogs.map((l) => (
                    <li
                      key={l.id}
                      className="rounded-xl border border-border-subtle bg-surface-elevated p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-info-text">
                          {l.action}
                        </span>
                        <span className="text-xs text-fg-muted">{l.actor}</span>
                      </div>
                      <p className="mt-1 text-sm text-fg-secondary">{l.reasoning}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
