"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Building2, ClipboardList, Clock, ShieldCheck } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import Button from "@/components/ui/Button";
import PriorityBadge from "@/components/ui/PriorityBadge";
import StatusBadge from "@/components/dashboard/StatusBadge";
import WorkflowPipeline from "@/components/ui/WorkflowPipeline";
import IncidentGroupsPreview from "@/components/citizen/IncidentGroupsPreview";
import { useI18n } from "@/i18n/provider";
import type { IncidentSuggestionGroup } from "@/types/dashboard";
import type { OfficerGrievanceItem } from "@/types/officer";

interface OfficerDashboardViewProps {
  grievances: OfficerGrievanceItem[];
  incidentGroups: IncidentSuggestionGroup[];
}

export default function OfficerDashboardView({
  grievances,
  incidentGroups,
}: OfficerDashboardViewProps) {
  const { t } = useI18n();

  const totalOpen = grievances.filter(
    (g) => g.status === "Pending" || g.status === "In Progress",
  ).length;
  const highPriority = grievances.filter(
    (g) => (g.priority === "High" || g.priority === "Critical") && g.status !== "Resolved",
  ).length;
  const pendingReview = grievances.filter((g) => g.status === "Pending").length;
  const awaitingVerification = grievances.filter((g) => g.status === "Resolved").length;

  const priorityQueue = grievances
    .filter((g) => g.status !== "Rejected" && g.status !== "Resolved")
    .sort((a, b) => {
      const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 };
      return rank[a.priority] - rank[b.priority];
    })
    .slice(0, 5);

  const deptSummary = Object.entries(
    grievances.reduce<Record<string, number>>((acc, item) => {
      acc[item.department] = (acc[item.department] ?? 0) + 1;
      return acc;
    }, {}),
  );

  const summaryCards = [
    {
      label: t("officer.kpiOpen"),
      value: totalOpen,
      helper: t("officer.kpiOpenHelper"),
      Icon: ClipboardList,
      tone: "bg-info-soft text-info-text ring-info-ring",
    },
    {
      label: t("officer.kpiPriority"),
      value: highPriority,
      helper: t("officer.kpiPriorityHelper"),
      Icon: AlertTriangle,
      tone: "bg-danger-soft text-danger-text ring-danger-ring",
    },
    {
      label: t("officer.kpiReview"),
      value: pendingReview,
      helper: t("officer.kpiReviewHelper"),
      Icon: Clock,
      tone: "bg-warning-soft text-warning-text ring-warning-ring",
    },
    {
      label: t("officer.kpiVerification"),
      value: awaitingVerification,
      helper: t("officer.kpiVerificationHelper"),
      Icon: ShieldCheck,
      tone: "bg-accent-soft text-accent-text ring-accent-ring",
    },
  ];

  return (
    <div className="space-y-6 lg:space-y-7">
      <PageHeader
        eyebrowKey="officer.eyebrow"
        titleKey="officer.dashboardTitle"
        descriptionKey="officer.dashboardDesc"
        actions={
          <Button href="/officer/grievances" size="md">
            {t("officer.openQueueBtn")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        }
      />

      <MockDataBanner
        titleKey="officer.bannerTitle"
        messageKey="officer.bannerDashboard"
      />

      <section className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:gap-5 xl:grid-cols-4">
        {summaryCards.map(({ label, value, helper, Icon, tone }) => (
          <article
            key={label}
            className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                  {label}
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-fg">{value}</p>
              </div>
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tone}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-xs text-fg-muted">{helper}</p>
          </article>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-fg">
                {t("officer.priorityQueueTitle")}
              </h2>
              <p className="text-xs text-fg-muted">{t("officer.priorityQueueSubtitle")}</p>
            </div>
            <Button href="/officer/grievances" variant="ghost" size="sm">
              {t("common.viewAll")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          <ul className="divide-y divide-border-subtle">
            {priorityQueue.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-elevated/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-info-text">
                      {item.id}
                    </span>
                    <PriorityBadge priority={item.priority} />
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1.5 truncate text-sm font-medium text-fg">{item.title}</p>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {item.department} · {item.ward}
                  </p>
                </div>
                <Link
                  href={`/officer/grievances/${item.id}`}
                  className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs font-semibold text-fg hover:border-border-strong hover:bg-surface-elevated"
                >
                  {t("officer.inspectCase")}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
          <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
            <Building2 className="h-4 w-4 text-info-text" aria-hidden="true" />
            <h2 className="text-base font-semibold text-fg">{t("officer.deptLoadTitle")}</h2>
          </div>
          <ul className="mt-4 space-y-3">
            {deptSummary.map(([dept, count]) => (
              <li key={dept} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-fg-secondary">{dept}</span>
                  <span className="shrink-0 font-mono font-semibold text-fg">{count}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full rounded-full bg-info-solid"
                    style={{
                      width: `${Math.round((count / grievances.length) * 100)}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-border-subtle pt-3 text-[11px] leading-relaxed text-fg-muted">
            {t("officer.deptLoadFootnote")}
          </p>
        </section>
      </div>

      <IncidentGroupsPreview groups={incidentGroups} detailBasePath="/officer/grievances" />

      <WorkflowPipeline compact />
    </div>
  );
}
