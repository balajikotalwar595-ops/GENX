"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ClipboardList,
  Clock,
  Flame,
  Layers,
} from "lucide-react";
import OfficerStatCard from "./OfficerStatCard";
import OfficerPriorityQueue from "./OfficerPriorityQueue";
import HotspotMapView from "./HotspotMapView";
import {
  incidentStatusStyle,
  translateIncidentStatus,
  translateWorkflowStatus,
  workflowStatusStyle,
} from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import Button from "@/components/ui/Button";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type {
  DepartmentPerformanceRow,
  OfficerGrievanceItem,
  OfficerIncidentItem,
  SlaRecordItem,
} from "@/types/officer";

interface OfficerDashboardViewProps {
  grievances: OfficerGrievanceItem[];
  incidents: OfficerIncidentItem[];
  slaRecords: SlaRecordItem[];
  departmentPerformance: DepartmentPerformanceRow[];
  todayIso: string;
}

export default function OfficerDashboardView({
  grievances,
  incidents,
  slaRecords,
  departmentPerformance,
  todayIso,
}: OfficerDashboardViewProps) {
  const { t, tCategory, locale } = useI18n();

  const totalGrievances = grievances.length;
  const activeIncidents = incidents.filter((i) => i.status !== "Closed (Mock)").length;
  const pendingReview = grievances.filter(
    (g) => g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review",
  ).length;
  const slaAtRisk = slaRecords.filter(
    (s) => s.riskState === "Overdue" || s.riskState === "At Risk",
  ).length;
  const highImpactIncidents = incidents.filter(
    (i) => i.priority === "High" || i.priority === "Critical",
  ).length;

  const recentActivity = [...grievances]
    .sort((a, b) => b.updatedOn.localeCompare(a.updatedOn))
    .slice(0, 5);

  const maxDeptAssigned = Math.max(1, ...departmentPerformance.map((d) => d.assigned));

  return (
    <div className="space-y-6">
      {/* Context Header */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-info-text">
              {t("officer.eyebrow")}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {t("officerOps.overviewTitle")}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-fg-secondary">
              {t("officerOps.overviewDesc")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-xs font-medium text-fg-secondary">
              <Calendar className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
              {t("officerOps.todayLabel")} {formatDate(todayIso, locale)}
            </span>
            <Button href="/officer/grievances" size="sm">
              {t("officer.openQueueBtn")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </section>

      {/* 5 Requested Overview KPI Cards */}
      <section aria-label={t("officerOps.kpiDisclaimer")}>
        <div className="grid grid-cols-1 gap-4 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <OfficerStatCard
            label={t("officerOps.kpiTotalGrievances")}
            value={totalGrievances}
            context={t("officerOps.kpiTotalGrievancesCtx")}
            Icon={ClipboardList}
            tone="neutral"
          />
          <OfficerStatCard
            label={t("officerOps.kpiActiveIncidents")}
            value={activeIncidents}
            context={t("officerOps.kpiActiveIncidentsCtx")}
            Icon={Layers}
            tone="blue"
          />
          <OfficerStatCard
            label={t("officerOps.kpiPendingReview")}
            value={pendingReview}
            context={t("officerOps.kpiPendingReviewCtx")}
            Icon={Clock}
            tone="orange"
          />
          <OfficerStatCard
            label={t("officerOps.kpiSlaAtRisk")}
            value={slaAtRisk}
            context={t("officerOps.kpiSlaAtRiskCtx")}
            Icon={AlertTriangle}
            tone="red"
          />
          <OfficerStatCard
            label={t("officerOps.kpiHighImpactIncidents")}
            value={highImpactIncidents}
            context={t("officerOps.kpiHighImpactIncidentsCtx")}
            Icon={Flame}
            tone="orange"
          />
        </div>
        <p className="mt-2 text-[11px] text-fg-muted">{t("officerOps.kpiDisclaimer")}</p>
      </section>

      {/* Priority Attention + Recent Grievance Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <OfficerPriorityQueue grievances={grievances} />

        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-fg">
                {t("officerOps.recentActivityTitle")}
              </h2>
              <p className="mt-0.5 text-xs text-fg-muted">
                {t("officerOps.recentActivitySubtitle")}
              </p>
            </div>
            <Button href="/officer/grievances" variant="ghost" size="sm">
              {t("common.viewAll")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-fg-muted">
              No citizen complaints recorded in PostgreSQL yet.
            </div>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {recentActivity.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/officer/grievances/${item.id}`}
                    className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-surface-elevated/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-info-text">
                          {item.id}
                        </span>
                        <PriorityBadge priority={item.priority} />
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-fg">{item.title}</p>
                      <p className="mt-0.5 text-xs text-fg-muted">
                        {tCategory(item.category)} · {item.ward} ·{" "}
                        {formatDate(item.updatedOn, locale)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                        workflowStatusStyle(item.workflowStatus),
                      )}
                    >
                      {translateWorkflowStatus(item.workflowStatus, t)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Geographic Hotspot Preview + Incident Intelligence Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-fg">
                {t("officerOps.hotspotPreviewTitle")}
              </h2>
              <p className="mt-0.5 text-xs text-fg-muted">
                {t("officerOps.hotspotPreviewSubtitle")}
              </p>
            </div>
            <Button href="/officer/hotspots" variant="ghost" size="sm">
              {t("officerOps.openFullMap")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
          <HotspotMapView grievances={grievances} compact />
        </section>

        <section className="flex flex-col rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-fg">
                {t("officerOps.incidentPreviewTitle")}
              </h2>
              <p className="mt-0.5 text-xs text-fg-muted">
                {t("officerOps.incidentPreviewSubtitle")}
              </p>
            </div>
            <Button href="/officer/incidents" variant="ghost" size="sm">
              {t("common.viewAll")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          {incidents.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border-subtle p-6 text-center text-xs text-fg-muted">
              No active multi-complaint or high-urgency incidents yet.
            </div>
          ) : (
            <ul className="flex-1 space-y-3">
              {incidents.map((inc) => (
                <li
                  key={inc.id}
                  className="rounded-xl border border-border-subtle bg-surface-elevated/55 p-3.5 transition-colors hover:border-border-strong"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/officer/incidents/${inc.id}`}
                      className="font-mono text-xs font-semibold text-info-text hover:underline"
                    >
                      {inc.id}
                    </Link>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
                        incidentStatusStyle(inc.status),
                      )}
                    >
                      {translateIncidentStatus(inc.status, t)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-fg">{inc.title}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-fg-muted">{inc.ward} ·</span>
                    {inc.relatedGrievanceIds.map((gid) => (
                      <Link
                        key={gid}
                        href={`/officer/grievances/${gid}`}
                        className="rounded bg-info-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-info-text ring-1 ring-info-ring hover:opacity-80"
                      >
                        {gid}
                      </Link>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Department Performance Summary */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-fg">{t("officerOps.deptPreviewTitle")}</h2>
            <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.deptPreviewSubtitle")}</p>
          </div>
          <Button href="/officer/departments" variant="ghost" size="sm">
            {t("officerOps.openDepartments")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>

        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departmentPerformance.map((dept) => (
            <li
              key={dept.department}
              className="rounded-xl border border-border-subtle bg-surface-elevated/45 p-3.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-fg">{dept.department}</span>
                <span className="shrink-0 font-mono text-fg-secondary">{dept.assigned}</span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full bg-brand-600 dark:bg-brand-400"
                  style={{ width: `${Math.round((dept.assigned / maxDeptAssigned) * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-fg-muted">
                {t("officerOps.colPending")}: {dept.pending} · {t("officerOps.colInProgress")}:{" "}
                {dept.inProgress} · {t("officerOps.colResolved")}: {dept.resolved}
                {dept.overdue > 0 ? ` · ${t("officerOps.colOverdue")}: ${dept.overdue}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
