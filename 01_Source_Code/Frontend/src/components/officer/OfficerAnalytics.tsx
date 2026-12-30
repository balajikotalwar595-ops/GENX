"use client";

import { translateVerificationOutcome, translateWorkflowStatus } from "./officerLabels";
import { useI18n } from "@/i18n/provider";
import type {
  OfficerGrievanceItem,
  OfficerWorkflowStatus,
  TrendPoint,
  VerificationOutcome,
  VerificationQueueItem,
} from "@/types/officer";

interface OfficerAnalyticsProps {
  grievances: OfficerGrievanceItem[];
  verifications: VerificationQueueItem[];
  trend: TrendPoint[];
}

function BarListCard({
  title,
  description,
  rows,
  max,
}: {
  title: string;
  description: string;
  rows: Array<{ label: string; value: number; barClass: string }>;
  max: number;
}) {
  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
      <h2 className="text-base font-semibold text-fg">{title}</h2>
      <p className="mt-0.5 text-xs text-fg-muted">{description}</p>
      <ul className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-fg-secondary">{row.label}</span>
              <span className="shrink-0 font-mono font-semibold text-fg">{row.value}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className={`h-full rounded-full ${row.barClass}`}
                style={{ width: `${max > 0 ? Math.round((row.value / max) * 100) : 0}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function OfficerAnalytics({
  grievances,
  verifications,
  trend,
}: OfficerAnalyticsProps) {
  const { t, tCategory } = useI18n();

  const statusOrder: Array<{ key: OfficerWorkflowStatus; bar: string }> = [
    { key: "Submitted", bar: "bg-warning-solid" },
    { key: "Under Review", bar: "bg-warning-solid" },
    { key: "In Progress", bar: "bg-info-solid" },
    { key: "Awaiting Verification", bar: "bg-warning-solid" },
    { key: "Resolved", bar: "bg-brand-600 dark:bg-brand-400" },
    { key: "Rejected", bar: "bg-danger-solid" },
  ];

  const statusRows = statusOrder
    .map(({ key, bar }) => ({
      label: translateWorkflowStatus(key, t),
      value: grievances.filter((g) => g.workflowStatus === key).length,
      barClass: bar,
    }))
    .filter((r) => r.value > 0);

  const categoryMap = grievances.reduce<Record<string, number>>((acc, g) => {
    const label = tCategory(g.category);
    acc[label] = (acc[label] ?? 0) + 1;
    return acc;
  }, {});
  const categoryRows = Object.entries(categoryMap)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value, barClass: "bg-info-solid" }));

  const wardMap = grievances.reduce<Record<string, number>>((acc, g) => {
    acc[g.ward] = (acc[g.ward] ?? 0) + 1;
    return acc;
  }, {});
  const wardRows = Object.entries(wardMap)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value, barClass: "bg-brand-500" }));

  const verifOrder: Array<{ key: VerificationOutcome; bar: string }> = [
    { key: "Verified by citizen", bar: "bg-brand-600 dark:bg-brand-400" },
    { key: "Awaiting response", bar: "bg-info-solid" },
    { key: "Requires officer review", bar: "bg-warning-solid" },
    { key: "Disputed by citizen", bar: "bg-danger-solid" },
  ];
  const verifRows = verifOrder.map(({ key, bar }) => ({
    label: translateVerificationOutcome(key, t),
    value: verifications.filter((v) => v.outcome === key).length,
    barClass: bar,
  }));

  const maxTrend = Math.max(1, ...trend.flatMap((p) => [p.submitted, p.resolved]));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarListCard
          title={t("officerOps.chartStatusTitle")}
          description={t("officerOps.chartStatusDesc")}
          rows={statusRows}
          max={Math.max(1, ...statusRows.map((r) => r.value))}
        />
        <BarListCard
          title={t("officerOps.chartCategoryTitle")}
          description={t("officerOps.chartCategoryDesc")}
          rows={categoryRows}
          max={Math.max(1, ...categoryRows.map((r) => r.value))}
        />
      </div>

      {/* Pure CSS/HTML responsive grouped bar chart for Resolution Trend (no extra charting package) */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">{t("officerOps.chartTrendTitle")}</h2>
            <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.chartTrendDesc")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-fg-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-info-solid" aria-hidden="true" />
              {t("officerOps.chartTrendSubmitted")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm bg-brand-600 dark:bg-brand-400"
                aria-hidden="true"
              />
              {t("officerOps.chartTrendResolved")}
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-6 gap-2 sm:gap-4" role="img" aria-label={t("officerOps.chartTrendTitle")}>
          {trend.map((pt) => (
            <div key={pt.label} className="flex flex-col items-center gap-2">
              <div className="flex h-40 w-full items-end justify-center gap-1 border-b border-border-subtle pb-1 sm:gap-1.5">
                <div
                  className="w-3 rounded-t bg-info-solid sm:w-5"
                  style={{ height: `${Math.round((pt.submitted / maxTrend) * 100)}%` }}
                  title={`${pt.label} – ${t("officerOps.chartTrendSubmitted")}: ${pt.submitted}`}
                />
                <div
                  className="w-3 rounded-t bg-brand-600 dark:bg-brand-400 sm:w-5"
                  style={{ height: `${Math.round((pt.resolved / maxTrend) * 100)}%` }}
                  title={`${pt.label} – ${t("officerOps.chartTrendResolved")}: ${pt.resolved}`}
                />
              </div>
              <div className="text-center">
                <p className="text-xs font-medium text-fg-secondary">{pt.label}</p>
                <p className="font-mono text-[10px] text-fg-muted">
                  {pt.submitted}/{pt.resolved}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarListCard
          title={t("officerOps.chartWardTitle")}
          description={t("officerOps.chartWardDesc")}
          rows={wardRows}
          max={Math.max(1, ...wardRows.map((r) => r.value))}
        />
        <BarListCard
          title={t("officerOps.chartVerificationTitle")}
          description={t("officerOps.chartVerificationDesc")}
          rows={verifRows}
          max={Math.max(1, ...verifRows.map((r) => r.value))}
        />
      </div>
    </div>
  );
}
