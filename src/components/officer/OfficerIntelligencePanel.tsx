"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  Clock,
  CopyCheck,
  FileSearch,
  Layers,
  LoaderCircle,
  Lock,
  Mail,
  MessageSquare,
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

export interface SerializedSimulatedOutboxItem {
  id: string;
  channel: string;
  eventType: string;
  recipientMasked: string;
  language: string;
  subject: string | null;
  bodyPreview: string;
  status: string;
  externalUrl: string | null;
  traceId: string;
  createdAt: string;
}

export interface SerializedOfficerIntelligence {
  policyState: SerializedOfficerPolicyState | null;
  similarCases: SerializedSimilarCase[];
  duplicateSuggestions: SerializedDuplicateSuggestion[];
  incidents: SerializedLinkedIncident[];
  mockWebhooks: SerializedMockWebhook[];
  simulatedNotifications: SerializedSimulatedOutboxItem[];
  auditLogs: SerializedAuditEntry[];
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
  const router = useRouter();
  const { t, locale } = useI18n();
  const {
    policyState,
    similarCases,
    duplicateSuggestions,
    incidents,
    mockWebhooks,
    simulatedNotifications,
    auditLogs,
  } = intelligence;

  const [suggestion, setSuggestion] = useState<OfficerAiSuggestion | null>(
    intelligence.lastAiSuggestion,
  );
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [agentRunning, setAgentRunning] = useState<boolean>(false);
  const [agentSummary, setAgentSummary] = useState<string | null>(null);
  const [agentResults, setAgentResults] = useState<ToolActionOutcome[]>([]);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentTraceId, setAgentTraceId] = useState<string | null>(null);

  const [demoBusy, setDemoBusy] = useState<boolean>(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [dupError, setDupError] = useState<string | null>(null);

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
      router.refresh();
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
        traceId?: string;
        summary?: string;
        toolResults?: ToolActionOutcome[];
        error?: string;
      };
      if (!res.ok || !data.toolResults) {
        setAgentError(data.error || t("officerOps.agentErrUnavailable"));
        return;
      }
      setAgentTraceId(data.traceId ?? null);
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
        traceId?: string;
        actions?: ToolActionOutcome[];
        demoTimeOffsetHours?: number;
        error?: string;
      };
      if (!res.ok) {
        setAgentError(data.error || t("officerOps.agentErrUnavailable"));
        return;
      }
      setAgentTraceId(data.traceId ?? null);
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
              {policyState.requiresHumanIntervention && (
                <span className="inline-flex items-center gap-1 rounded-full border border-danger-ring bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger-text">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {t("officerOps.agentInterventionBadge")}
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
                  {policyState.demoTimeOffsetHours > 0
                    ? ` · +${policyState.demoTimeOffsetHours}h demo`
                    : ""}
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

      {/* Policy-Guarded Agent Actions & Demo SLA Time Control */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
              <Bot className="h-4 w-4 text-accent-text" aria-hidden="true" />
              {t("officerOps.agentTitle")}
            </h3>
            <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.agentSubtitle")}</p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={agentRunning || !policyState}
            aria-busy={agentRunning}
            onClick={() => void handleRunAgent()}
          >
            {agentRunning ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Bot className="h-4 w-4" aria-hidden="true" />
            )}
            {agentRunning ? t("officerOps.agentRunningBtn") : t("officerOps.agentRunBtn")}
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-elevated p-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-fg-secondary">
            <Clock className="h-3.5 w-3.5 text-warning-solid" aria-hidden="true" />
            {t("officerOps.demoClockLabel")}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={demoBusy || !policyState}
            onClick={() => void handleDemoTime(24)}
          >
            +24h
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={demoBusy || !policyState}
            onClick={() => void handleDemoTime(48)}
          >
            +48h
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={demoBusy || !policyState}
            onClick={() => void handleDemoTime(120)}
          >
            +5d
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={demoBusy || !policyState || policyState.demoTimeOffsetHours === 0}
            onClick={() => void handleDemoTime(0, true)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("officerOps.demoResetBtn")}
          </Button>
          <span className="text-[11px] text-fg-muted">{t("officerOps.demoClockNote")}</span>
        </div>

        {agentError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
          >
            {agentError}
          </p>
        )}

        {agentSummary && (
          <div className="mt-3 rounded-xl border border-info-ring bg-info-soft p-3 text-xs text-info-text">
            <p className="font-serif font-medium">{agentSummary}</p>
            {agentTraceId && (
              <p className="mt-1 font-mono text-[11px] opacity-80">traceId: {agentTraceId}</p>
            )}
          </div>
        )}

        {agentResults.length > 0 && (
          <ul className="mt-3 space-y-2 text-xs">
            {agentResults.map((res, idx) => (
              <li
                key={`${idx}-${res.toolName}`}
                className="flex flex-col gap-1 rounded-xl border border-border-subtle bg-surface-elevated p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-fg">{res.toolName}</span>
                  <span className="ml-2 font-serif text-fg-secondary">{res.summary}</span>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    res.allowed
                      ? "bg-accent-soft text-accent-text"
                      : "bg-warning-soft text-warning-text",
                  )}
                >
                  {res.allowed ? t("officerOps.agentAllowed") : t("officerOps.agentBlocked")}
                </span>
              </li>
            ))}
          </ul>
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
              <p className="mt-1.5 font-serif text-sm leading-relaxed text-fg">{suggestion.summary}</p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {t("officerOps.aiStepsLabel")}
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 font-serif text-sm text-fg-secondary">
                {suggestion.suggestedSteps.map((step, idx) => (
                  <li key={`${idx}-${step.slice(0, 16)}`}>{step}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 border-t border-border-subtle pt-3 text-xs">
              <p className="font-serif text-fg-secondary">
                <span className="font-sans font-semibold text-fg">{t("officerOps.aiEvidenceLabel")}: </span>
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

      {/* Linked Incidents */}
      {incidents.length > 0 && (
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
            <Layers className="h-4 w-4 text-info-text" aria-hidden="true" />
            <h3 className="text-base font-semibold text-fg">{t("officerOps.linkedIncidentsTitle")}</h3>
          </div>
          <ul className="mt-3 space-y-2.5 text-xs">
            {incidents.map((inc) => (
              <li
                key={inc.incidentId}
                className="rounded-xl border border-info-ring/60 bg-info-soft/40 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-info-text">{inc.incidentId}</span>
                  <span className="rounded bg-surface px-2 py-0.5 font-mono text-[11px] text-fg-secondary">
                    {inc.status}
                  </span>
                </div>
                <p className="mt-1 font-medium text-fg">{inc.title}</p>
                <p className="mt-1 text-fg-secondary">
                  {t("officerOps.linkedComplaintIdsLabel")}:{" "}
                  <span className="font-mono">{inc.linkedComplaintIds.join(", ")}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Duplicate Suggestions (Approve links to Incident / Reject dismisses — never merges) */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="border-b border-border-subtle pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
            <CopyCheck className="h-4 w-4 text-warning-solid" aria-hidden="true" />
            {t("officerOps.intelDuplicatesTitle")}
          </h3>
          <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.intelDuplicatesNote")}</p>
        </div>

        {dupError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-danger-ring bg-danger-soft px-3 py-2 text-xs text-danger-text"
          >
            {dupError}
          </p>
        )}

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
                    {dup.incidentId && (
                      <span className="rounded bg-info-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-info-text">
                        {dup.incidentId}
                      </span>
                    )}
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

                {dup.status === "SUGGESTED" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={decidingId === dup.id}
                      onClick={() => void handleDuplicateDecision(dup.id, "approve")}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("officerOps.dupApproveBtn")}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={decidingId === dup.id}
                      onClick={() => void handleDuplicateDecision(dup.id, "reject")}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("officerOps.dupRejectBtn")}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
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

      {/* Simulated Outbox (Email / WhatsApp / Webhook) */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-info-text" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-fg">{t("extOps.outboxTitle")}</h3>
          </div>
          <span className="rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-0.5 text-[10px] font-medium text-fg-muted">
            {simulatedNotifications.length} {t("extOps.outboxCountLabel")}
          </span>
        </div>
        {simulatedNotifications.length === 0 ? (
          <p className="mt-3 text-xs text-fg-muted">{t("extOps.outboxEmpty")}</p>
        ) : (
          <ul className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1 text-xs">
            {simulatedNotifications.map((item) => {
              const Icon =
                item.channel === "EMAIL"
                  ? Mail
                  : item.channel === "WHATSAPP"
                    ? MessageSquare
                    : Webhook;
              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-fg">
                      <Icon className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
                      {item.channel} · {item.eventType}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        item.status === "LIVE_SENT"
                          ? "bg-accent-soft text-accent-text"
                          : item.status === "SIMULATED_SENT"
                            ? "bg-info-soft text-info-text"
                            : item.status === "SKIPPED_POLICY"
                              ? "bg-warning-soft text-warning-text"
                              : "bg-danger-soft text-danger-text",
                      )}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-fg-muted">
                    To: <span className="font-mono text-fg-secondary">{item.recipientMasked}</span> ·{" "}
                    {item.language.toUpperCase()}
                    {item.externalUrl ? ` · ${item.externalUrl}` : ""}
                  </p>
                  {item.subject && (
                    <p className="mt-1 font-semibold text-fg">{item.subject}</p>
                  )}
                  <p className="mt-1 whitespace-pre-line font-serif leading-relaxed text-fg-secondary">
                    {item.bodyPreview}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-fg-muted">
                    trace: {item.traceId} · {formatDate(item.createdAt.slice(0, 10), locale)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Mock Webhooks & AI_SYSTEM Audit Trail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
          <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
            <Webhook className="h-4 w-4 text-accent-text" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-fg">{t("officerOps.mockWebhooksTitle")}</h3>
          </div>
          {mockWebhooks.length === 0 ? (
            <p className="mt-3 text-xs text-fg-muted">{t("officerOps.mockWebhooksEmpty")}</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {mockWebhooks.map((w) => (
                <li
                  key={w.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-fg">{w.mockWebhookId}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        w.status === "MOCK_SENT"
                          ? "bg-accent-soft text-accent-text"
                          : "bg-warning-soft text-warning-text",
                      )}
                    >
                      {w.status}
                    </span>
                  </div>
                  <p className="mt-1 text-fg-secondary">
                    {w.eventType} · {w.departmentName}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-fg-muted">trace: {w.traceId}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
          <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
            <ShieldAlert className="h-4 w-4 text-info-text" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-fg">{t("officerOps.auditTrailTitle")}</h3>
          </div>
          {auditLogs.length === 0 ? (
            <p className="mt-3 text-xs text-fg-muted">{t("officerOps.auditTrailEmpty")}</p>
          ) : (
            <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
              {auditLogs.map((l) => (
                <li
                  key={l.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-info-text">{l.action}</span>
                    <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
                      {l.actor}
                    </span>
                  </div>
                  <p className="mt-1 text-fg-secondary">{l.reasoning}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-fg-muted">trace: {l.traceId}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
