"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Layers, MapPin } from "lucide-react";
import {
  incidentStatusStyle,
  translateIncidentStatus,
  translateWorkflowStatus,
  workflowStatusStyle,
} from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import MockDataBanner from "@/components/ui/MockDataBanner";
import Button from "@/components/ui/Button";
import LocationPreviewMap from "@/components/citizen/LocationPreviewMap";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem, OfficerIncidentItem, OfficerWorkflowStatus } from "@/types/officer";

interface IncidentDetailPanelProps {
  incident: OfficerIncidentItem;
  relatedGrievances: OfficerGrievanceItem[];
}

export default function IncidentDetailPanel({
  incident,
  relatedGrievances,
}: IncidentDetailPanelProps) {
  const { t, tCategory, locale } = useI18n();

  const statusBreakdown = relatedGrievances.reduce<Record<string, number>>((acc, item) => {
    acc[item.workflowStatus] = (acc[item.workflowStatus] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href="/officer/incidents" variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("officerOps.incidentDetailBack")}
        </Button>
      </div>

      <MockDataBanner messageKey="officerOps.incidentsBanner" />

      {/* Incident Header */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-info-text">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {incident.id}
              </span>
              <span className="text-fg-muted">·</span>
              <span className="text-xs font-medium text-fg-muted">
                {tCategory(incident.category)}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-fg sm:text-2xl">
              {incident.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-fg-secondary">{incident.summary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={incident.priority} />
            <span
              className={cn(
                "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
                incidentStatusStyle(incident.status),
              )}
            >
              {translateIncidentStatus(incident.status, t)}
            </span>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("officerOps.colAffectedWard")}</dt>
            <dd className="mt-1 text-fg-secondary">{incident.ward}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("officerOps.colSuggestedDept")}</dt>
            <dd className="mt-1 text-fg-secondary">{incident.suggestedDepartment}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">
              {t("officerOps.incidentSourceLabel")}
            </dt>
            <dd className="mt-1 text-xs font-medium text-warning-text">
              {t("officerOps.incidentSourceValue")}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("dashboard.colSubmitted")}</dt>
            <dd className="mt-1 text-fg-secondary">{formatDate(incident.detectedOn, locale)}</dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Individual Related Grievances */}
          <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
            <div className="border-b border-border-subtle px-5 py-4">
              <h3 className="text-base font-semibold text-fg">
                {t("officerOps.incidentRelatedListTitle")} ({relatedGrievances.length})
              </h3>
              <p className="mt-0.5 text-xs text-fg-muted">
                {t("officerOps.incidentRelatedListNote")}
              </p>
            </div>

            <ul className="divide-y divide-border-subtle">
              {relatedGrievances.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/officer/grievances/${item.id}`}
                    className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-surface-elevated/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-info-text">
                          {item.id}
                        </span>
                        <PriorityBadge priority={item.priority} />
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                            workflowStatusStyle(item.workflowStatus),
                          )}
                        >
                          {translateWorkflowStatus(item.workflowStatus, t)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-fg">{item.title}</p>
                      <p className="mt-0.5 text-xs text-fg-muted">
                        {item.location} · {formatDate(item.submittedOn, locale)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-info-text">
                      {t("common.openCase")}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Shared Location */}
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
              <MapPin className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("officerOps.incidentLocationTitle")}
            </h3>
            <p className="mt-1 text-sm text-fg-secondary">{incident.locationLabel}</p>
            <div className="mt-4">
              <LocationPreviewMap
                lat={incident.coordinates.lat}
                lng={incident.coordinates.lng}
                label={`${incident.id}: ${incident.locationLabel}`}
              />
            </div>
          </section>
        </div>

        {/* Right Info Panels */}
        <aside className="space-y-5">
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">
              {t("officerOps.incidentBreakdownTitle")}
            </h3>
            <ul className="mt-3 space-y-2.5">
              {Object.entries(statusBreakdown).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset",
                      workflowStatusStyle(status as OfficerWorkflowStatus),
                    )}
                  >
                    {translateWorkflowStatus(status as OfficerWorkflowStatus, t)}
                  </span>
                  <span className="font-mono font-semibold text-fg">{count}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-fg">
              {t("officerOps.incidentImpactTitle")}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
              {incident.impactSummary}
            </p>
          </section>

          <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
            <h3 className="text-sm font-semibold text-fg">{t("officerOps.incidentCoordTitle")}</h3>
            <ul className="mt-3 space-y-2.5">
              {incident.coordinationActions.map((action, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-fg-secondary">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info-text"
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">{action}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
