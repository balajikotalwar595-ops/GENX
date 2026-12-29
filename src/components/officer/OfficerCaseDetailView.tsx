"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, Layers, MapPin, ShieldCheck, UserCheck } from "lucide-react";
import ResolutionNotesPanel from "./ResolutionNotesPanel";
import StatusBadge from "@/components/dashboard/StatusBadge";
import PriorityBadge from "@/components/ui/PriorityBadge";
import StatusTimeline from "@/components/ui/StatusTimeline";
import MockDataBanner from "@/components/ui/MockDataBanner";
import Button from "@/components/ui/Button";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem } from "@/types/officer";

interface OfficerCaseDetailViewProps {
  grievance: OfficerGrievanceItem;
}

export default function OfficerCaseDetailView({ grievance }: OfficerCaseDetailViewProps) {
  const { t, tCategory, locale } = useI18n();

  const assignmentText =
    grievance.status === "Pending"
      ? t("officer.unassignedLabel")
      : t("officer.noRealOfficerLabel");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href="/officer/grievances" variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("officer.backToQueue")}
        </Button>
        <Button href={`/complaints/${grievance.id}`} variant="ghost" size="sm">
          {t("officer.viewCitizenPerspective")}
        </Button>
      </div>

      <MockDataBanner
        titleKey="officer.bannerCaseTitle"
        messageKey="officer.bannerCase"
      />

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-info-text">
                {grievance.id}
              </span>
              <span className="text-fg-muted" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-fg-muted">
                {tCategory(grievance.category)}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-fg sm:text-2xl">
              {grievance.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
              {grievance.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={grievance.priority} />
            <StatusBadge status={grievance.status} />
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("complaints.departmentLabel")}</dt>
            <dd className="mt-1 text-fg-secondary">{grievance.department}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("track.locationLabel")}</dt>
            <dd className="mt-1 flex items-start gap-1.5 text-fg-secondary">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info-text" aria-hidden="true" />
              <span>
                {grievance.location} ({grievance.ward})
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("dashboard.colSubmitted")}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-fg">
              <Calendar className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
              <time dateTime={grievance.submittedOn}>
                {formatDate(grievance.submittedOn, locale)}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("officer.assignmentPreview")}</dt>
            <dd className="mt-1 flex items-start gap-1.5 text-xs text-fg-muted">
              <UserCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-solid" aria-hidden="true" />
              <span>{assignmentText}</span>
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <ResolutionNotesPanel initialNotes={grievance.resolutionNotesDraft} />

          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <h3 className="text-base font-semibold text-fg">{t("officer.workflowTimelineTitle")}</h3>
            <div className="mt-5">
              <StatusTimeline entries={grievance.timeline} />
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Layers className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("officer.incidentRelatedTitle")}
            </h3>
            {grievance.incidentRef ? (
              <div className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-fg-secondary">
                <p>
                  {t("officer.incidentGroupLabel")}{" "}
                  <span className="font-mono font-semibold text-info-text">
                    {grievance.incidentRef}
                  </span>
                </p>
                <p>{t("officer.incidentKeepDistinct")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {grievance.relatedIds.map((relId) => (
                    <Link
                      key={relId}
                      href={`/officer/grievances/${relId}`}
                      className="rounded-md border border-info-ring bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-info-text hover:bg-surface-elevated"
                    >
                      {relId}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
                {t("officer.incidentNone")}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <ShieldCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
              {t("officer.feedbackVerificationTitle")}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
              {grievance.verificationStatusLabel}
            </p>
            <div className="mt-4 rounded-xl border border-dashed border-border-strong bg-surface-elevated p-3.5 text-[11px] leading-relaxed text-fg-muted">
              {t("officer.feedbackPlaceholderBox")}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
