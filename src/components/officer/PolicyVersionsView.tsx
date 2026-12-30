"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Layers,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";

interface PolicyVersionRow {
  version: string;
  isActive: boolean;
  status: string;
  departmentCount: number;
  categoryCount: number;
  localRuleCount: number;
  fieldCount: number;
  hasLocalRules: boolean;
  hasFields: boolean;
  hasEvidenceMode: boolean;
  hasEscalationHours: boolean;
  activatedAt: string | null;
}

interface PolicyLogRow {
  id: string;
  policyVersion: string;
  eventType: string;
  previousActiveVersion: string | null;
  actor: string;
  summary: string;
  errorFile: string | null;
  errorRow: number | null;
  errorField: string | null;
  errorReason: string | null;
  createdAt: string;
}

interface PolicyOverviewData {
  activeVersion: string | null;
  availableVersions: string[];
  availableInvalidFixtures: string[];
  versions: PolicyVersionRow[];
  logs: PolicyLogRow[];
}

interface PolicyCaseSnapshot {
  policyVersion: string;
  departmentId: string;
  departmentName: string;
  slaDays: number;
  dueAt: string;
  needsHumanReview: boolean;
  evidenceMode: string | null;
  requiredFields: string[];
  missingOrInvalidFields: string[];
  supervisorEscalationHours: number;
  seniorEscalationHours: number;
}

interface ReevaluatedCaseDiff {
  complaintId: string;
  ticketCode: string;
  title: string;
  categoryId: string;
  taluka: string;
  originalSubmittedAt: string;
  usedLocalRule: boolean;
  before: PolicyCaseSnapshot;
  after: PolicyCaseSnapshot;
  changedFields: string[];
}

interface ValidationFailureBanner {
  errorFile: string;
  errorRow: number | null;
  errorField: string | null;
  errorReason: string;
  activeVersionPreserved: string | null;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

export default function PolicyVersionsView({
  initialOverview,
}: {
  initialOverview: PolicyOverviewData;
}) {
  const { t } = useI18n();
  const [overview, setOverview] = useState<PolicyOverviewData>(initialOverview);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [lastActivatedVersion, setLastActivatedVersion] = useState<string | null>(null);
  const [beforeAfter, setBeforeAfter] = useState<ReevaluatedCaseDiff[]>([]);
  const [validationFailure, setValidationFailure] = useState<ValidationFailureBanner | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const reloadOverview = async (): Promise<void> => {
    const res = await fetch("/api/officer/policies", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as PolicyOverviewData;
      setOverview(data);
    }
  };

  const runActivate = async (version: string, invalidMasterOverride?: string): Promise<void> => {
    const key = invalidMasterOverride ? `invalid:${invalidMasterOverride}` : `ver:${version}`;
    setBusyKey(key);
    setValidationFailure(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/officer/policies/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          invalidMasterOverride ? { version, invalidMasterOverride } : { version },
        ),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 422) {
          setValidationFailure({
            errorFile: data.errorFile ?? invalidMasterOverride ?? version,
            errorRow: data.errorRow ?? null,
            errorField: data.errorField ?? null,
            errorReason: data.errorReason ?? data.error ?? "Validation failed",
            activeVersionPreserved: data.activeVersionPreserved ?? overview.activeVersion,
          });
        } else {
          setStatusMessage(data.error ?? "Policy activation failed.");
        }
      } else {
        setLastActivatedVersion(data.version);
        setBeforeAfter(Array.isArray(data.beforeAfter) ? data.beforeAfter : []);
        setStatusMessage(
          data.activated
            ? `${data.version} activated atomically. Re-evaluated ${data.reevaluatedComplaints} open complaint(s).`
            : `${data.version} is already active.`,
        );
      }
      await reloadOverview();
    } catch {
      setStatusMessage("Network error while activating policy version.");
    } finally {
      setBusyKey(null);
    }
  };

  const loadedMap = new Map(overview.versions.map((v) => [v.version, v]));

  return (
    <div className="space-y-6">
      {/* Active policy summary */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-fg-muted">
                {t("policyOps.activeLabel")}
              </p>
              <h2 className="text-lg font-bold text-fg">
                {overview.activeVersion ?? "None"}
              </h2>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success-ring bg-success-soft px-3 py-1 text-xs font-semibold text-success-text">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {t("policyOps.atomicGuardBadge")}
          </span>
        </div>

        {statusMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-info-ring bg-info-soft px-3.5 py-2.5 text-sm text-info-text">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {validationFailure && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-danger-ring bg-danger-soft p-4 text-sm text-danger-text"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {t("policyOps.validationRejectedTitle")} —{" "}
                  {validationFailure.errorFile}
                  {validationFailure.errorRow ? ` (row ${validationFailure.errorRow})` : ""}
                </p>
                <p className="text-xs">{validationFailure.errorReason}</p>
                <p className="text-xs font-medium">
                  {t("policyOps.activePreservedPrefix")}{" "}
                  <strong>{validationFailure.activeVersionPreserved ?? "—"}</strong>
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Version cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overview.availableVersions.map((ver) => {
          const loaded = loadedMap.get(ver);
          const isActive = overview.activeVersion === ver;
          const busy = busyKey === `ver:${ver}`;

          return (
            <div
              key={ver}
              className={cn(
                "flex flex-col justify-between rounded-2xl border bg-surface p-5 shadow-card",
                isActive ? "border-brand-600 ring-1 ring-brand-600/20" : "border-border-subtle",
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-fg">{ver}</h3>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      isActive
                        ? "bg-success-soft text-success-text"
                        : loaded
                          ? "bg-surface-elevated text-fg-secondary"
                          : "bg-warning-soft text-warning-text",
                    )}
                  >
                    {isActive
                      ? t("policyOps.badgeActive")
                      : loaded
                        ? loaded.status
                        : t("policyOps.badgeNotLoaded")}
                  </span>
                </div>
                {loaded ? (
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-fg-secondary">
                    <div>
                      <dt className="text-fg-muted">{t("policyOps.depts")}</dt>
                      <dd className="font-semibold text-fg">{loaded.departmentCount}</dd>
                    </div>
                    <div>
                      <dt className="text-fg-muted">{t("policyOps.categories")}</dt>
                      <dd className="font-semibold text-fg">{loaded.categoryCount}</dd>
                    </div>
                    <div>
                      <dt className="text-fg-muted">{t("policyOps.localRules")}</dt>
                      <dd className="font-semibold text-fg">{loaded.localRuleCount}</dd>
                    </div>
                    <div>
                      <dt className="text-fg-muted">{t("policyOps.fields")}</dt>
                      <dd className="font-semibold text-fg">{loaded.fieldCount}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 text-xs text-fg-muted">{t("policyOps.readyToValidate")}</p>
                )}
              </div>

              <button
                type="button"
                disabled={isActive || busyKey !== null}
                onClick={() => runActivate(ver)}
                className={cn(
                  "mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors",
                  isActive
                    ? "cursor-default bg-surface-elevated text-fg-muted"
                    : "bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60",
                )}
              >
                {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {isActive ? t("policyOps.badgeActive") : `${t("policyOps.activateBtn")} ${ver}`}
              </button>
            </div>
          );
        })}
      </section>

      {/* Before / After Open Case Re-evaluation Table */}
      {beforeAfter.length > 0 && (
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-fg">
              {t("policyOps.beforeAfterTitle")} ({lastActivatedVersion})
            </h3>
            <p className="mt-0.5 text-xs text-fg-muted">{t("policyOps.beforeAfterDesc")}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-border-subtle text-fg-muted">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{t("policyOps.colCase")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("policyOps.colSubmitted")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("policyOps.colDept")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("policyOps.colSla")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("policyOps.colEvidence")}</th>
                  <th className="py-2 font-semibold">{t("policyOps.colEscalation")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {beforeAfter.map((item) => (
                  <tr key={item.complaintId}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-fg">{item.complaintId}</p>
                      <p className="text-fg-muted">
                        {item.categoryId} · {item.taluka}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-fg-secondary">
                      {formatDate(item.originalSubmittedAt)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="text-fg-muted">{item.before.departmentId}</span>
                      {" → "}
                      <span className="font-semibold text-fg">{item.after.departmentId}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="text-fg-muted">{item.before.slaDays}d</span>
                      {" → "}
                      <span className="font-semibold text-fg">{item.after.slaDays}d</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="text-fg-muted">{item.before.evidenceMode ?? "—"}</span>
                      {" → "}
                      <span className="font-semibold text-fg">{item.after.evidenceMode ?? "—"}</span>
                    </td>
                    <td className="py-2.5">
                      <span className="text-fg-muted">
                        {item.before.supervisorEscalationHours}/{item.before.seniorEscalationHours}h
                      </span>
                      {" → "}
                      <span className="font-semibold text-fg">
                        {item.after.supervisorEscalationHours}/{item.after.seniorEscalationHours}h
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Invalid V3 Safety Tests */}
      {overview.availableInvalidFixtures.length > 0 && (
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
          <div className="mb-3 flex items-center gap-2">
            <FileWarning className="h-4 w-4 text-warning-text" aria-hidden="true" />
            <h3 className="text-base font-semibold text-fg">{t("policyOps.invalidTestsTitle")}</h3>
          </div>
          <p className="mb-4 text-xs text-fg-muted">{t("policyOps.invalidTestsDesc")}</p>
          <div className="flex flex-wrap gap-2">
            {overview.availableInvalidFixtures.map((fixture) => {
              const busy = busyKey === `invalid:${fixture}`;
              return (
                <button
                  key={fixture}
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => runActivate("V3", fixture)}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-warning-ring bg-warning-soft px-3 text-xs font-medium text-warning-text transition-colors hover:opacity-90 disabled:opacity-60"
                >
                  {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Test {fixture}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Activation Log */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <h3 className="mb-3 text-base font-semibold text-fg">{t("policyOps.logTitle")}</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-border-subtle text-fg-muted">
              <tr>
                <th className="py-2 pr-3 font-semibold">{t("policyOps.colEvent")}</th>
                <th className="py-2 pr-3 font-semibold">{t("policyOps.colVersion")}</th>
                <th className="py-2 pr-3 font-semibold">{t("policyOps.colActor")}</th>
                <th className="py-2 pr-3 font-semibold">{t("policyOps.colSummary")}</th>
                <th className="py-2 font-semibold">{t("policyOps.colDate")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {overview.logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 font-semibold">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px]",
                        log.eventType === "ACTIVATED"
                          ? "bg-success-soft text-success-text"
                          : log.eventType === "VALIDATION_FAILED"
                            ? "bg-danger-soft text-danger-text"
                            : "bg-surface-elevated text-fg-secondary",
                      )}
                    >
                      {log.eventType}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-fg">{log.policyVersion}</td>
                  <td className="py-2 pr-3 text-fg-secondary">{log.actor}</td>
                  <td className="py-2 pr-3 text-fg-secondary">
                    {log.summary}
                    {log.errorReason ? (
                      <span className="block text-danger-text">
                        {log.errorFile}
                        {log.errorRow ? `:${log.errorRow}` : ""} — {log.errorReason}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 text-fg-muted">{formatDate(log.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
