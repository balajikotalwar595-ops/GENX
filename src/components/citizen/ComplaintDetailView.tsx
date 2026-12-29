"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, Layers, MapPin, Paperclip, ShieldCheck } from "lucide-react";
import StatusBadge from "@/components/dashboard/StatusBadge";
import PriorityBadge from "@/components/ui/PriorityBadge";
import StatusTimeline from "@/components/ui/StatusTimeline";
import MockDataBanner from "@/components/ui/MockDataBanner";
import Button from "@/components/ui/Button";
import LocationPreviewMap from "./LocationPreviewMap";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintDetail } from "@/types/dashboard";

interface ComplaintDetailViewProps {
  complaint: ComplaintDetail;
}

export default function ComplaintDetailView({ complaint }: ComplaintDetailViewProps) {
  const { t, tCategory, locale } = useI18n();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button href="/complaints" variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("complaints.backToList")}
        </Button>
        <Button href="/track" variant="ghost" size="sm">
          {t("complaints.trackAnother")}
        </Button>
      </div>

      <MockDataBanner compact messageKey="common.bannerDetail" />

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-info-text">
                {complaint.id}
              </span>
              <span className="text-fg-muted" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-fg-muted">
                {tCategory(complaint.category)}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-fg sm:text-2xl">
              {complaint.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
              {complaint.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={complaint.priority} />
            <StatusBadge status={complaint.status} />
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("dashboard.colSubmitted")}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-fg">
              <Calendar className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
              <time dateTime={complaint.submittedOn}>
                {formatDate(complaint.submittedOn, locale)}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("complaints.lastUpdated")}</dt>
            <dd className="mt-1 text-fg">
              <time dateTime={complaint.updatedOn}>
                {formatDate(complaint.updatedOn, locale)}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("complaints.departmentLabel")}</dt>
            <dd className="mt-1 text-fg-secondary">{complaint.department}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-fg-muted">{t("complaints.ward")}</dt>
            <dd className="mt-1 text-fg-secondary">{complaint.ward}</dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <h3 className="text-base font-semibold text-fg">{t("complaints.timelineTitle")}</h3>
            <p className="mt-0.5 text-xs text-fg-muted">{t("complaints.timelineSubtitle")}</p>
            <div className="mt-5">
              <StatusTimeline entries={complaint.timeline} />
            </div>
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
              <MapPin className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("complaints.locationTitle")}
            </h3>
            <p className="mt-1 text-sm text-fg-secondary">
              {complaint.location}
              {complaint.landmark ? ` · ${t("complaints.landmarkPrefix")} ${complaint.landmark}` : ""}
            </p>
            <div className="mt-4">
              <LocationPreviewMap
                lat={complaint.coordinates.lat}
                lng={complaint.coordinates.lng}
                label={`${complaint.id}: ${complaint.location}`}
              />
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Layers className="h-4 w-4 text-info-text" aria-hidden="true" />
              {t("complaints.relatedTitle")}
            </h3>
            {complaint.incidentRef ? (
              <div className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-fg-secondary">
                <p>
                  {t("complaints.relatedGroupPrefix")}{" "}
                  <span className="font-mono font-semibold text-info-text">
                    {complaint.incidentRef}
                  </span>
                </p>
                <p>{t("complaints.relatedKeepSeparate", { id: complaint.id })}</p>
                <div className="flex flex-wrap gap-1.5">
                  {complaint.relatedIds.map((relId) => (
                    <Link
                      key={relId}
                      href={`/complaints/${relId}`}
                      className="rounded-md border border-info-ring bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-info-text hover:bg-surface-elevated"
                    >
                      {relId}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
                {t("complaints.relatedNone")}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Paperclip className="h-4 w-4 text-warning-solid" aria-hidden="true" />
              {t("complaints.evidenceTitle")}
            </h3>
            {complaint.evidence.length === 0 ? (
              <p className="mt-2 text-xs text-fg-muted">{t("complaints.evidenceEmpty")}</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {complaint.evidence.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-xl border border-border-subtle bg-surface-elevated p-3 text-xs"
                  >
                    <p className="truncate font-medium text-fg">{ev.fileName}</p>
                    <p className="mt-0.5 text-fg-muted">
                      {ev.kind} · {ev.sizeLabel}
                    </p>
                    <p className="mt-1 text-[11px] text-fg-muted">{ev.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <ShieldCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
              {t("complaints.verificationTitle")}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
              {complaint.verificationNote}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
