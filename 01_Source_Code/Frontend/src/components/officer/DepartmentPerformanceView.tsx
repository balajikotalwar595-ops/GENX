"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, FileSpreadsheet, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { REAL_DEPARTMENTS } from "@/lib/departments";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { PredictiveSlaInsights } from "@/backend/services/predictiveSlaService";
import type { OfficerGrievanceItem, SlaRecordItem } from "@/types/officer";

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface DepartmentPerformanceViewProps {
  grievances: OfficerGrievanceItem[];
  slaRecords?: SlaRecordItem[];
  predictiveInsights?: PredictiveSlaInsights;
}

export default function DepartmentPerformanceView({
  grievances,
  slaRecords = [],
  predictiveInsights,
}: DepartmentPerformanceViewProps) {
  const { t } = useI18n();
  const [days, setDays] = useState<string>("all");
  const [selectedDept, setSelectedDept] = useState<string | null>(null);
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  const filteredGrievances = useMemo(() => {
    if (days === "all") return grievances;
    const nowMs = Date.now();
    return grievances.filter((item) => {
      const age = (nowMs - Date.parse(`${item.submittedOn}T00:00:00Z`)) / 86400_000;
      return age <= Number(days);
    });
  }, [grievances, days]);

  const rows = useMemo(() => {
    const deptSet = new Set<string>([...REAL_DEPARTMENTS, ...grievances.map((g) => g.department)]);
    return Array.from(deptSet)
      .map((department) => {
        const list = filteredGrievances.filter((g) => g.department === department);
        const assigned = list.length;
        const pending = list.filter(
          (g) => g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review",
        ).length;
        const inProgress = list.filter(
          (g) =>
            g.workflowStatus === "Assigned" ||
            g.workflowStatus === "In Progress" ||
            g.workflowStatus === "Awaiting Verification",
        ).length;
        const resolved = list.filter((g) => g.workflowStatus === "Resolved").length;
        const overdue = list.filter((g) =>
          slaRecords.some((s) => s.grievanceId === g.id && s.riskState === "Overdue"),
        ).length;
        const rate = assigned > 0 ? Math.round((resolved / assigned) * 100) : 0;

        return {
          department,
          assigned,
          pending,
          inProgress,
          resolved,
          overdue,
          rate,
          trend: assigned === 0 ? "No cases" : overdue > 0 ? "Needs attention" : "Active",
        };
      })
      .sort((a, b) => b.assigned - a.assigned);
  }, [filteredGrievances, grievances, slaRecords]);

  const visibleRows = useMemo(
    () => (selectedDept ? rows.filter((r) => r.department === selectedDept) : rows),
    [rows, selectedDept],
  );

  const timeOptions = [
    { value: "all", label: t("officerOps.timeAll") },
    { value: "7", label: t("officerOps.time7") },
    { value: "14", label: t("officerOps.time14") },
    { value: "30", label: t("officerOps.time30") },
  ];

  const showDownloadToast = (msg: string): void => {
    setDownloadToast(msg);
    setTimeout(() => setDownloadToast(null), 2600);
  };

  const handleDownloadCsv = (): void => {
    const headers = [
      "Department",
      "Assigned",
      "Pending",
      "In Progress",
      "Resolved",
      "Overdue",
      "Resolution Rate (%)",
      "Status",
    ];
    const csvLines = [
      headers.map(escapeCsvCell).join(","),
      ...visibleRows.map((row) =>
        [
          row.department,
          row.assigned,
          row.pending,
          row.inProgress,
          row.resolved,
          row.overdue,
          `${row.rate}%`,
          row.trend,
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    const stamp = new Date().toISOString().slice(0, 10);
    const rangeTag = days === "all" ? "all" : `last-${days}d`;
    const blob = new Blob([`\uFEFF${csvLines.join("\r\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    triggerDownload(blob, `nextciv-department-performance-${rangeTag}-${stamp}.csv`);
    showDownloadToast("Department Performance CSV downloaded");
  };

  return (
    <div className="space-y-6">
      {downloadToast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-accent-ring bg-accent-soft px-4 py-2.5 text-xs font-medium text-accent-text"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {downloadToast}
        </div>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <p className="text-xs text-fg-muted">
          {t("officerOps.showingPreviewOf", {
            shown: filteredGrievances.length,
            total: grievances.length,
          })}
        </p>
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:justify-end">
          <SelectFilter
            id="dept-time-filter"
            label={t("officerOps.timeFilterAria")}
            value={days}
            onChange={setDays}
            options={timeOptions}
            className="w-full sm:w-44"
          />
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleDownloadCsv}
            className="w-full sm:w-auto"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Download CSV
          </Button>
        </div>
      </section>

      {/* Large Interactive Circular Progress Rings per Department */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">{t("officerOps.deptPreviewTitle")}</h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              Live database metrics — click any department circle to filter the table below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-fg-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden="true" />
              {t("officerOps.colResolved")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-info-solid" aria-hidden="true" />
              {t("officerOps.colInProgress")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-warning-solid" aria-hidden="true" />
              {t("officerOps.colPending")}
            </span>
            {selectedDept && (
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface-elevated px-2.5 py-0.5 text-[11px] font-semibold text-fg transition-colors hover:bg-surface-subtle"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Show All
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => {
            const isSelected = selectedDept === row.department;
            const radius = 58;
            const circumference = 2 * Math.PI * radius;
            const resolvedLen = row.assigned > 0 ? (row.resolved / row.assigned) * circumference : 0;
            const inProgressLen =
              row.assigned > 0 ? (row.inProgress / row.assigned) * circumference : 0;
            const pendingLen = row.assigned > 0 ? (row.pending / row.assigned) * circumference : 0;

            return (
              <div
                key={row.department}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedDept((curr) => (curr === row.department ? null : row.department))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedDept((curr) => (curr === row.department ? null : row.department));
                  }
                }}
                className={cn(
                  "group flex cursor-pointer flex-col items-center rounded-2xl border p-5 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
                  isSelected
                    ? "border-brand-600 bg-accent-soft/45 ring-2 ring-brand-500/25"
                    : "border-border-subtle bg-surface-elevated/40 hover:border-border-strong hover:bg-surface-elevated/80",
                )}
              >
                {/* Big circular multi-segment donut chart */}
                <div className="relative flex h-40 w-40 items-center justify-center">
                  <svg
                    viewBox="0 0 144 144"
                    className="h-full w-full -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="72"
                      cy="72"
                      r={radius}
                      fill="none"
                      strokeWidth="13"
                      className="stroke-surface-subtle"
                    />
                    {resolvedLen > 0 && (
                      <circle
                        cx="72"
                        cy="72"
                        r={radius}
                        fill="none"
                        strokeWidth="13"
                        strokeLinecap="butt"
                        strokeDasharray={`${resolvedLen} ${circumference}`}
                        strokeDashoffset={0}
                        className="stroke-brand-600 transition-all duration-500 dark:stroke-brand-400"
                      />
                    )}
                    {inProgressLen > 0 && (
                      <circle
                        cx="72"
                        cy="72"
                        r={radius}
                        fill="none"
                        strokeWidth="13"
                        strokeLinecap="butt"
                        strokeDasharray={`${inProgressLen} ${circumference}`}
                        strokeDashoffset={-resolvedLen}
                        className="stroke-info-solid transition-all duration-500"
                      />
                    )}
                    {pendingLen > 0 && (
                      <circle
                        cx="72"
                        cy="72"
                        r={radius}
                        fill="none"
                        strokeWidth="13"
                        strokeLinecap="butt"
                        strokeDasharray={`${pendingLen} ${circumference}`}
                        strokeDashoffset={-(resolvedLen + inProgressLen)}
                        className="stroke-warning-solid transition-all duration-500"
                      />
                    )}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center px-3">
                    <span
                      className={cn(
                        "font-mono text-2xl font-bold tracking-tight",
                        row.assigned > 0 ? "text-fg" : "text-fg-muted",
                      )}
                    >
                      {row.rate}%
                    </span>
                    <span className="mt-0.5 text-[11px] font-medium text-fg-secondary">
                      {row.assigned} {row.assigned === 1 ? "case" : "cases"}
                    </span>
                    <span className="text-[10px] text-fg-muted">resolved</span>
                  </div>
                </div>

                {/* Department name */}
                <h3 className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-fg">
                  {row.department}
                </h3>

                {/* Live mini breakdown badges */}
                <div className="mt-3 grid w-full grid-cols-3 gap-1.5 text-[11px]">
                  <div className="rounded-lg bg-accent-soft/70 px-2 py-1.5">
                    <p className="font-mono font-bold text-accent-text">{row.resolved}</p>
                    <p className="truncate text-[10px] text-fg-muted">{t("officerOps.colResolved")}</p>
                  </div>
                  <div className="rounded-lg bg-info-soft/80 px-2 py-1.5">
                    <p className="font-mono font-bold text-info-text">{row.inProgress}</p>
                    <p className="truncate text-[10px] text-fg-muted">{t("officerOps.colInProgress")}</p>
                  </div>
                  <div className="rounded-lg bg-warning-soft/80 px-2 py-1.5">
                    <p className="font-mono font-bold text-warning-text">{row.pending}</p>
                    <p className="truncate text-[10px] text-fg-muted">{t("officerOps.colPending")}</p>
                  </div>
                </div>

                <div className="mt-3 flex w-full items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px]">
                  <span
                    className={cn(
                      "font-medium",
                      row.overdue > 0 ? "text-danger-text" : "text-fg-muted",
                    )}
                  >
                    {row.overdue > 0 ? `${row.overdue} overdue` : row.trend}
                  </span>
                  <Link
                    href={`/officer/grievances?q=${encodeURIComponent(row.department)}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-0.5 font-semibold text-accent-text hover:underline"
                  >
                    View cases
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Consistent Department Metrics Table */}
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        {selectedDept && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-accent-soft/40 px-5 py-2.5 text-xs">
            <span className="font-medium text-fg">
              Showing metrics for <strong className="text-accent-text">{selectedDept}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedDept(null)}
              className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear filter
            </button>
          </div>
        )}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
              <tr>
                <th scope="col" className="px-5 py-3">
                  {t("officerOps.colDepartment")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {t("officerOps.colAssigned")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {t("officerOps.colPending")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {t("officerOps.colInProgress")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {t("officerOps.colResolved")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {t("officerOps.colOverdue")}
                </th>
                <th scope="col" className="px-5 py-3 text-center">
                  {t("officerOps.colResolutionRate")}
                </th>
                <th scope="col" className="px-5 py-3">
                  {t("officerOps.colTrend")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {visibleRows.map((row) => (
                <tr key={row.department} className="hover:bg-surface-elevated/50">
                  <td className="px-5 py-4 font-medium text-fg">{row.department}</td>
                  <td className="px-5 py-4 text-center font-mono font-semibold text-fg">
                    {row.assigned}
                  </td>
                  <td className="px-5 py-4 text-center font-mono text-warning-text">
                    {row.pending}
                  </td>
                  <td className="px-5 py-4 text-center font-mono text-info-text">
                    {row.inProgress}
                  </td>
                  <td className="px-5 py-4 text-center font-mono text-accent-text">
                    {row.resolved}
                  </td>
                  <td className="px-5 py-4 text-center font-mono font-semibold text-danger-text">
                    {row.overdue}
                  </td>
                  <td className="px-5 py-4 text-center font-mono text-fg-secondary">{row.rate}%</td>
                  <td className="px-5 py-4 text-xs text-fg-secondary">{row.trend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="divide-y divide-border-subtle md:hidden">
          {visibleRows.map((row) => (
            <li key={row.department} className="space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-fg">{row.department}</p>
                <span className="font-mono text-xs font-semibold text-accent-text">{row.rate}%</span>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-surface-elevated p-2 text-center">
                  <dt className="text-[10px] text-fg-muted">{t("officerOps.colAssigned")}</dt>
                  <dd className="font-mono font-semibold text-fg">{row.assigned}</dd>
                </div>
                <div className="rounded-lg bg-warning-soft p-2 text-center">
                  <dt className="text-[10px] text-warning-text">{t("officerOps.colPending")}</dt>
                  <dd className="font-mono font-semibold text-warning-text">{row.pending}</dd>
                </div>
                <div className="rounded-lg bg-info-soft p-2 text-center">
                  <dt className="text-[10px] text-info-text">{t("officerOps.colInProgress")}</dt>
                  <dd className="font-mono font-semibold text-info-text">{row.inProgress}</dd>
                </div>
                <div className="rounded-lg bg-accent-soft p-2 text-center">
                  <dt className="text-[10px] text-accent-text">{t("officerOps.colResolved")}</dt>
                  <dd className="font-mono font-semibold text-accent-text">{row.resolved}</dd>
                </div>
                <div className="rounded-lg bg-danger-soft p-2 text-center">
                  <dt className="text-[10px] text-danger-text">{t("officerOps.colOverdue")}</dt>
                  <dd className="font-mono font-semibold text-danger-text">{row.overdue}</dd>
                </div>
                <div className="rounded-lg bg-surface-elevated p-2 text-center">
                  <dt className="text-[10px] text-fg-muted">{t("officerOps.colTrend")}</dt>
                  <dd className="truncate text-[10px] font-medium text-fg-secondary">{row.trend}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </section>

      {predictiveInsights && (
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
          <div className="border-b border-border-subtle pb-3">
            <h3 className="text-base font-semibold text-fg">{t("extOps.predictiveDeptTitle")}</h3>
            <p className="mt-0.5 text-xs text-fg-muted">
              {t("extOps.predictiveDeptDesc", {
                count: predictiveInsights.historySummary.totalHistoryRows,
              })}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl bg-surface-elevated p-3">
              <p className="text-[11px] text-fg-muted">{t("extOps.histAvgTurnaround")}</p>
              <p className="mt-1 font-mono text-lg font-bold text-fg">
                {predictiveInsights.historySummary.overallAvgTurnaroundDays}d
              </p>
            </div>
            <div className="rounded-xl bg-surface-elevated p-3">
              <p className="text-[11px] text-fg-muted">{t("extOps.histAvgSla")}</p>
              <p className="mt-1 font-mono text-lg font-bold text-fg">
                {predictiveInsights.historySummary.overallAvgConfiguredSlaDays}d
              </p>
            </div>
            <div className="rounded-xl bg-warning-soft p-3">
              <p className="text-[11px] text-warning-text">{t("extOps.histBreachRate")}</p>
              <p className="mt-1 font-mono text-lg font-bold text-warning-text">
                {predictiveInsights.historySummary.overallBreachRatePercent}%
              </p>
            </div>
            <div className="rounded-xl bg-danger-soft p-3">
              <p className="text-[11px] text-danger-text">{t("extOps.histHotspotsCount")}</p>
              <p className="mt-1 font-mono text-lg font-bold text-danger-text">
                {predictiveInsights.chronicHotspots.length}
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-border-subtle text-fg-muted">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{t("officer.colDepartment")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("extOps.colHistoryCases")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("extOps.histAvgTurnaround")}</th>
                  <th className="py-2 pr-3 font-semibold">{t("extOps.histAvgSla")}</th>
                  <th className="py-2 font-semibold">{t("extOps.histBreachRate")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {predictiveInsights.departmentMetrics.slice(0, 10).map((m) => (
                  <tr key={m.key}>
                    <td className="py-2 pr-3 font-medium text-fg">{m.label}</td>
                    <td className="py-2 pr-3 font-mono text-fg-secondary">{m.resolvedCases}</td>
                    <td className="py-2 pr-3 font-mono font-semibold text-fg">
                      {m.avgTurnaroundDays}d
                    </td>
                    <td className="py-2 pr-3 font-mono text-fg-secondary">
                      {m.avgConfiguredSlaDays}d
                    </td>
                    <td className="py-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold",
                          m.breachRatePercent >= 35
                            ? "bg-danger-soft text-danger-text"
                            : m.breachRatePercent >= 15
                              ? "bg-warning-soft text-warning-text"
                              : "bg-accent-soft text-accent-text",
                        )}
                      >
                        {m.breachRatePercent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {predictiveInsights.chronicHotspots.length > 0 && (
            <div className="mt-5 border-t border-border-subtle pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {t("extOps.chronicTitle")}
              </h4>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {predictiveInsights.chronicHotspots.slice(0, 9).map((h) => (
                  <div
                    key={`${h.taluka}-${h.categoryId}`}
                    className="rounded-xl border border-warning-ring bg-warning-soft/50 px-3 py-2 text-xs"
                  >
                    <p className="font-semibold text-fg">
                      {h.taluka} · {h.categoryId}
                    </p>
                    <p className="text-[11px] text-fg-secondary">{h.category}</p>
                    <p className="mt-1 font-mono text-[11px] text-warning-text">
                      {h.totalCount} total ({h.historyCount} hist, {h.openCount} open) ·{" "}
                      {h.historicalBreachRatePercent}% breach
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
