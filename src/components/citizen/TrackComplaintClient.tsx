"use client";

import { useState, type FormEvent } from "react";
import { Layers, MapPin, Search, ShieldCheck } from "lucide-react";
import StatusBadge from "@/components/dashboard/StatusBadge";
import PriorityBadge from "@/components/ui/PriorityBadge";
import StatusTimeline from "@/components/ui/StatusTimeline";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintDetail } from "@/types/dashboard";

interface TrackComplaintClientProps {
  complaints: ComplaintDetail[];
}

export default function TrackComplaintClient({ complaints }: TrackComplaintClientProps) {
  const { t, tCategory, locale } = useI18n();
  const [inputId, setInputId] = useState<string>("NXC-2026-1048");
  const [searchedId, setSearchedId] = useState<string>("NXC-2026-1048");

  const match = complaints.find(
    (item) => item.id.toLowerCase() === searchedId.trim().toLowerCase(),
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setSearchedId(inputId.trim());
  };

  const quickPick = (id: string): void => {
    setInputId(id);
    setSearchedId(id);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={inputId}
              onChange={(event) => setInputId(event.target.value)}
              placeholder={t("track.inputPlaceholder")}
              aria-label={t("track.inputAria")}
              className="h-11 w-full rounded-lg border border-border-subtle bg-surface-elevated pl-10 pr-4 font-mono text-sm text-fg placeholder:font-sans placeholder:text-fg-muted focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-3 focus:ring-brand-500/20"
            />
          </div>
          <Button type="submit" size="lg" className="w-full sm:w-auto">
            {t("track.submitBtn")}
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-fg-muted">{t("track.sampleIds")}</span>
          {complaints.slice(0, 5).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => quickPick(item.id)}
              className="rounded-md border border-info-ring bg-info-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-info-text transition-colors hover:opacity-85"
            >
              {item.id}
            </button>
          ))}
        </div>
      </section>

      {!match ? (
        <EmptyState
          title={t("track.notFoundTitle")}
          description={t("track.notFoundDesc", { id: searchedId || "—" })}
          action={
            <Button variant="secondary" onClick={() => quickPick("NXC-2026-1048")}>
              {t("track.loadSample")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-info-text">{match.id}</p>
                <h3 className="mt-1 text-lg font-semibold text-fg">{match.title}</h3>
                <p className="mt-1 text-xs text-fg-muted">
                  {t("track.submittedUpdated", {
                    submitted: formatDate(match.submittedOn, locale),
                    updated: formatDate(match.updatedOn, locale),
                  })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <PriorityBadge priority={match.priority} />
                <StatusBadge status={match.status} />
              </div>
            </div>

            <div className="mt-6">
              <StatusTimeline entries={match.timeline} />
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
              <h3 className="text-sm font-semibold text-fg">{t("track.snapshotTitle")}</h3>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-fg-muted">{t("dashboard.colCategory")}</dt>
                  <dd className="font-medium text-fg">{tCategory(match.category)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-muted">{t("track.locationLabel")}</dt>
                  <dd className="mt-0.5 flex items-start gap-1.5 text-fg-secondary">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info-text" aria-hidden="true" />
                    <span>
                      {match.location} ({match.ward})
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-muted">{t("complaints.departmentLabel")}</dt>
                  <dd className="text-fg-secondary">{match.department}</dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-border-subtle pt-4">
                <Button href={`/complaints/${match.id}`} variant="secondary" className="w-full">
                  {t("track.openFullDetails")}
                </Button>
              </div>
            </section>

            {match.incidentRef && (
              <section className="rounded-2xl border border-info-ring bg-info-soft p-5">
                <div className="flex items-center gap-2 text-xs font-semibold text-info-text">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  {t("track.incidentLinkPrefix")} {match.incidentRef}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
                  {t("track.incidentLinkBody", { ids: match.relatedIds.join(", ") })}
                </p>
              </section>
            )}

            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-semibold text-fg">
                <ShieldCheck className="h-4 w-4 text-accent-text" aria-hidden="true" />
                {t("track.outcomeVerificationTitle")}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-fg-muted">{match.verificationNote}</p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
