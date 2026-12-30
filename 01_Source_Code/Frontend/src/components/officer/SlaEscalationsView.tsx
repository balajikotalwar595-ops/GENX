"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Clock, FilterX, LoaderCircle, ShieldAlert } from "lucide-react";
import { slaStateStyle, translateEscalation, translateSlaState } from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { REAL_DEPARTMENTS } from "@/lib/departments";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { PredictiveSlaInsights } from "@/backend/services/predictiveSlaService";
import type { SlaRecordItem } from "@/types/officer";

interface SlaEscalationsViewProps {
  records: SlaRecordItem[];
  predictiveInsights?: PredictiveSlaInsights;
}

export default function SlaEscalationsView({
  records,
  predictiveInsights,
}: SlaEscalationsViewProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [sweeping, setSweeping] = useState<boolean>(false);
  const [sweepMsg, setSweepMsg] = useState<string | null>(null);

  const runSweep = async (): Promise<void> => {
    setSweeping(true);
    setSweepMsg(null);
    try {
      const res = await fetch("/api/officer/sla/sweep", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setSweepMsg(data.error ?? "SLA sweep failed.");
        return;
      }
      setSweepMsg(
        `Scanned ${data.scanned} open case(s): ${data.remindersTriggered} reminder(s), ${data.escalationsTriggered} escalation(s), ${data.skippedProtected} protected review-only.`,
      );
      router.refresh();
    } catch {
      setSweepMsg("Network error while running SLA sweep.");
    } finally {
      setSweeping(false);
    }
  };
  const [riskState, setRiskState] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");
  const [department, setDepartment] = useState<string>("all");

  const filtered = useMemo(() => {
    return records.filter((item) => {
      if (riskState !== "all" && item.riskState !== riskState) return false;
      if (priority !== "all" && item.priority !== priority) return false;
      if (department !== "all" && item.department !== department) return false;
      return true;
    });
  }, [records, riskState, priority, department]);

  const overdueCount = records.filter((r) => r.riskState === "Overdue").length;
  const atRiskCount = records.filter((r) => r.riskState === "At Risk").length;
  const onTrackCount = records.filter((r) => r.riskState === "On Track").length;

  const remainingText = (item: SlaRecordItem): string => {
    if (item.riskState === "Closed") return t("officerOps.slaClosedLabel");
    if (item.remainingHours < 0) {
      return t("officerOps.slaOverdueHours", { hours: Math.abs(item.remainingHours) });
    }
    return t("officerOps.slaRemainingHours", { hours: item.remainingHours });
  };

  const stateOptions = [
    { value: "all", label: t("officerOps.slaAllStates") },
    { value: "Overdue", label: t("officerOps.slaStateOverdue") },
    { value: "At Risk", label: t("officerOps.slaStateAtRisk") },
    { value: "On Track", label: t("officerOps.slaStateOnTrack") },
    { value: "Closed", label: t("officerOps.slaStateClosed") },
  ];

  const priorityOptions = [
    { value: "all", label: t("officer.allPriorities") },
    { value: "Critical", label: t("priority.critical") },
    { value: "High", label: t("priority.high") },
    { value: "Medium", label: t("priority.medium") },
    { value: "Low", label: t("priority.low") },
  ];

  const deptOptions = [
    { value: "all", label: t("officer.allDepartments") },
    ...Array.from(new Set([...REAL_DEPARTMENTS, ...records.map((r) => r.department)])).map(
      (d) => ({ value: d, label: d }),
    ),
  ];

  const hasFilters = riskState !== "all" || priority !== "all" || department !== "all";

  return (
    <div className="space-y-6">
      {/* Prototype Rules + Summary */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-warning-ring bg-warning-soft p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-warning-text">
            <Clock className="h-4 w-4 text-warning-solid" aria-hidden="true" />
            {t("officerOps.slaRulesTitle")}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-fg">
            <span className="rounded-lg border border-danger-ring bg-surface px-2.5 py-1 text-danger-text">
              {t("officerOps.slaRuleCritical")}
            </span>
            <span className="rounded-lg border border-warning-ring bg-surface px-2.5 py-1 text-warning-text">
              {t("officerOps.slaRuleHigh")}
            </span>
            <span className="rounded-lg border border-info-ring bg-surface px-2.5 py-1 text-info-text">
              {t("officerOps.slaRuleMedium")}
            </span>
            <span className="rounded-lg border border-accent-ring bg-surface px-2.5 py-1 text-accent-text">
              {t("officerOps.slaRuleLow")}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={sweeping}
              onClick={() => void runSweep()}
            >
              {sweeping ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {sweeping ? t("extOps.sweepingBtn") : t("extOps.runSweepBtn")}
            </Button>
            {sweepMsg && <span className="text-xs font-medium text-fg">{sweepMsg}</span>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card">
          <div className="flex flex-col justify-center rounded-xl bg-danger-soft p-2.5 text-center">
            <p className="font-mono text-xl font-bold text-danger-text">{overdueCount}</p>
            <p className="text-[11px] font-medium text-danger-text">
              {t("officerOps.slaStateOverdue")}
            </p>
          </div>
          <div className="flex flex-col justify-center rounded-xl bg-warning-soft p-2.5 text-center">
            <p className="font-mono text-xl font-bold text-warning-text">{atRiskCount}</p>
            <p className="text-[11px] font-medium text-warning-text">
              {t("officerOps.slaStateAtRisk")}
            </p>
          </div>
          <div className="flex flex-col justify-center rounded-xl bg-info-soft p-2.5 text-center">
            <p className="font-mono text-xl font-bold text-info-text">{onTrackCount}</p>
            <p className="text-[11px] font-medium text-info-text">
              {t("officerOps.slaStateOnTrack")}
            </p>
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectFilter
            id="sla-state-filter"
            label={t("officerOps.colSlaState")}
            value={riskState}
            onChange={setRiskState}
            options={stateOptions}
          />
          <SelectFilter
            id="sla-priority-filter"
            label={t("officer.priorityFilterAria")}
            value={priority}
            onChange={setPriority}
            options={priorityOptions}
          />
          <SelectFilter
            id="sla-dept-filter"
            label={t("officer.deptFilterAria")}
            value={department}
            onChange={setDepartment}
            options={deptOptions}
          />
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={() => {
                setRiskState("all");
                setPriority("all");
                setDepartment("all");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-info-text hover:underline"
            >
              <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
              {t("common.clearFilters")}
            </button>
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("officerOps.slaEmptyTitle")}
          description={t("officerOps.slaEmptyDesc")}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setRiskState("all");
                setPriority("all");
                setDepartment("all");
              }}
            >
              {t("common.resetFilters")}
            </Button>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    {t("dashboard.colTicketId")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officer.colGrievance")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.colPriority")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colDepartment")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colSlaDeadline")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colRemaining")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colSlaState")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colEscalation")}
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
                    </td>
                    <td className="max-w-[230px] px-5 py-4">
                      <p className="truncate font-medium text-fg" title={item.title}>
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-fg-muted">{item.ward}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <PriorityBadge priority={item.priority} />
                    </td>
                    <td className="max-w-[170px] truncate px-5 py-4 text-xs text-fg-secondary">
                      {item.department}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {formatDate(item.deadlineDate, locale)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold">
                      <span
                        className={cn(
                          item.riskState === "Overdue" && "text-danger-text",
                          item.riskState === "At Risk" && "text-warning-text",
                          item.riskState === "On Track" && "text-info-text",
                          item.riskState === "Closed" && "text-fg-muted",
                        )}
                      >
                        {remainingText(item)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          slaStateStyle(item.riskState),
                        )}
                      >
                        {item.riskState === "Overdue" && (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        )}
                        {translateSlaState(item.riskState, t)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {translateEscalation(item.escalationStatus, t)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-border-subtle md:hidden">
            {filtered.map((item) => (
              <li key={item.grievanceId} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/officer/grievances/${item.grievanceId}`}
                    className="font-mono text-xs font-semibold text-info-text"
                  >
                    {item.grievanceId}
                  </Link>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                      slaStateStyle(item.riskState),
                    )}
                  >
                    {translateSlaState(item.riskState, t)}
                  </span>
                </div>
                <p className="text-sm font-medium text-fg">{item.title}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  <PriorityBadge priority={item.priority} />
                  <span>{formatDate(item.deadlineDate, locale)}</span>
                  <span className="font-mono font-semibold text-fg">{remainingText(item)}</span>
                </div>
                <p className="text-[11px] text-fg-secondary">
                  {translateEscalation(item.escalationStatus, t)} · {item.department}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {predictiveInsights && predictiveInsights.openCaseRisks.length > 0 && (
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
          <div className="border-b border-border-subtle pb-3">
            <h3 className="text-base font-semibold text-fg">{t("extOps.riskPanelTitle")}</h3>
            <p className="mt-0.5 text-xs text-fg-muted">{t("extOps.riskPanelDesc")}</p>
          </div>
          <ul className="mt-3 space-y-2 text-xs">
            {predictiveInsights.openCaseRisks.map((risk) => (
              <li
                key={risk.complaintId}
                className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface-elevated p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <Link
                    href={`/officer/grievances/${risk.complaintId}`}
                    className="font-mono font-semibold text-info-text hover:underline"
                  >
                    {risk.complaintId}
                  </Link>
                  <p className="truncate font-medium text-fg">{risk.title}</p>
                  <p className="mt-0.5 text-[11px] text-fg-secondary">{risk.riskReason}</p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold",
                    risk.riskLevel === "HIGH"
                      ? "bg-danger-soft text-danger-text"
                      : risk.riskLevel === "MEDIUM"
                        ? "bg-warning-soft text-warning-text"
                        : "bg-accent-soft text-accent-text",
                  )}
                >
                  {risk.riskLevel} · {risk.riskScore}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
