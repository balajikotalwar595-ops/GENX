"use client";

import { useMemo, useState } from "react";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { MOCK_REFERENCE_DATE_ISO, OFFICER_DEPARTMENTS, officerSlaRecords } from "@/data/officer";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem } from "@/types/officer";

interface DepartmentPerformanceViewProps {
  grievances: OfficerGrievanceItem[];
}

const REF_MS = Date.parse(`${MOCK_REFERENCE_DATE_ISO}T23:59:59Z`);

const TREND_LABEL: Record<string, string> = {
  "Public Works Department (Mock)": "Steady",
  "Water Supply & Drainage (Mock)": "Monitoring",
  "Electrical Maintenance (Mock)": "Improving",
  "Sanitation & Waste Management (Mock)": "Needs attention",
  "Parks & Horticulture (Mock)": "Steady",
  "Traffic & Enforcement (Mock)": "Low volume",
};

export default function DepartmentPerformanceView({
  grievances,
}: DepartmentPerformanceViewProps) {
  const { t } = useI18n();
  const [days, setDays] = useState<string>("all");

  const filteredGrievances = useMemo(() => {
    if (days === "all") return grievances;
    return grievances.filter((item) => {
      const age = (REF_MS - Date.parse(`${item.submittedOn}T00:00:00Z`)) / 86400_000;
      return age <= Number(days);
    });
  }, [grievances, days]);

  const rows = useMemo(() => {
    return OFFICER_DEPARTMENTS.map((department) => {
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
        officerSlaRecords.some((s) => s.grievanceId === g.id && s.riskState === "Overdue"),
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
        trend: TREND_LABEL[department] ?? "Illustrative",
      };
    }).sort((a, b) => b.assigned - a.assigned);
  }, [filteredGrievances]);

  const maxAssigned = Math.max(1, ...rows.map((r) => r.assigned));

  const timeOptions = [
    { value: "all", label: t("officerOps.timeAll") },
    { value: "7", label: t("officerOps.time7") },
    { value: "14", label: t("officerOps.time14") },
    { value: "30", label: t("officerOps.time30") },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <p className="text-xs text-fg-muted">
          {t("officerOps.showingPreviewOf", {
            shown: filteredGrievances.length,
            total: grievances.length,
          })}
        </p>
        <SelectFilter
          id="dept-time-filter"
          label={t("officerOps.timeFilterAria")}
          value={days}
          onChange={setDays}
          options={timeOptions}
          className="w-full sm:w-48"
        />
      </section>

      {/* Stacked Workload Bar Summary */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
        <h2 className="text-base font-semibold text-fg">{t("officerOps.deptPreviewTitle")}</h2>
        <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.deptPreviewSubtitle")}</p>
        <ul className="mt-4 space-y-3.5">
          {rows.map((row) => {
            const scale = (n: number) => (maxAssigned > 0 ? `${(n / maxAssigned) * 100}%` : "0%");
            return (
              <li key={row.department} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-fg">{row.department}</span>
                  <span className="shrink-0 font-mono text-fg-secondary">
                    {row.assigned} ({row.rate}%)
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  {row.resolved > 0 && (
                    <div
                      className="h-full bg-brand-600 dark:bg-brand-400"
                      style={{ width: scale(row.resolved) }}
                      title={`${t("officerOps.colResolved")}: ${row.resolved}`}
                    />
                  )}
                  {row.inProgress > 0 && (
                    <div
                      className="h-full bg-info-solid"
                      style={{ width: scale(row.inProgress) }}
                      title={`${t("officerOps.colInProgress")}: ${row.inProgress}`}
                    />
                  )}
                  {row.pending > 0 && (
                    <div
                      className="h-full bg-warning-solid"
                      style={{ width: scale(row.pending) }}
                      title={`${t("officerOps.colPending")}: ${row.pending}`}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Consistent Department Metrics Table */}
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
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
              {rows.map((row) => (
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
                  <td className="px-5 py-4 text-xs text-fg-secondary">{row.trend} (mock)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="divide-y divide-border-subtle md:hidden">
          {rows.map((row) => (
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
    </div>
  );
}
