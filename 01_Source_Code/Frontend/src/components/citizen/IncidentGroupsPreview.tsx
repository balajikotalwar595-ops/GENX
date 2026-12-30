"use client";

import Link from "next/link";
import { GitBranch, Layers } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import type { IncidentSuggestionGroup } from "@/types/dashboard";

interface IncidentGroupsPreviewProps {
  groups: IncidentSuggestionGroup[];
  detailBasePath?: string;
}

export default function IncidentGroupsPreview({
  groups,
  detailBasePath = "/complaints",
}: IncidentGroupsPreviewProps) {
  const { t, tCategory } = useI18n();

  const statusLabel = (status: IncidentSuggestionGroup["status"]): string => {
    if (status === "Suggested (Illustrative)") return t("incidents.statusSuggested");
    if (status === "Under Coordination (Mock)") return t("incidents.statusCoordination");
    return t("incidents.statusVerification");
  };

  return (
    <section
      className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card"
      aria-labelledby="incident-preview-heading"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-info-text">
            {t("incidents.eyebrow")}
          </p>
          <h2 id="incident-preview-heading" className="mt-0.5 text-base font-semibold text-fg">
            {t("incidents.title")}
          </h2>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-warning-ring bg-warning-soft px-2.5 py-1 text-[11px] font-medium text-warning-text">
          <GitBranch className="h-3 w-3" aria-hidden="true" />
          {t("incidents.badge")}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <article
            key={group.code}
            className="flex flex-col rounded-xl border border-border-subtle bg-surface-elevated/60 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-info-soft text-info-text ring-1 ring-info-ring">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs font-semibold text-info-text">{group.code}</span>
              </div>
              <span className="rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                {statusLabel(group.status)}
              </span>
            </div>

            <h3 className="mt-3 text-sm font-semibold text-fg">{group.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{group.summary}</p>

            <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
              <div>
                <dt className="inline font-medium">{t("incidents.categoryLabel")}:</dt>{" "}
                <dd className="inline text-fg-secondary">{tCategory(group.category)}</dd>
              </div>
              <div>
                <dt className="inline font-medium">{t("incidents.wardLabel")}:</dt>{" "}
                <dd className="inline text-fg-secondary">{group.ward}</dd>
              </div>
            </dl>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-fg-muted">
                {t("incidents.ticketIdsLabel")}
              </span>
              {group.complaintIds.map((id) => (
                <Link
                  key={id}
                  href={`${detailBasePath}/${id}`}
                  className="rounded-md border border-info-ring bg-info-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-info-text transition-colors hover:opacity-85"
                >
                  {id}
                </Link>
              ))}
            </div>

            <p className="mt-3 border-t border-border-subtle pt-2.5 text-[11px] text-fg-muted">
              {group.caveat}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
