"use client";

import { ArrowRight, Calendar, Eye } from "lucide-react";
import StatusBadge from "./StatusBadge";
import Button from "@/components/ui/Button";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { Complaint } from "@/types/dashboard";

interface RecentComplaintsProps {
  complaints: Complaint[];
}

export default function RecentComplaints({ complaints }: RecentComplaintsProps) {
  const { t, tCategory, locale } = useI18n();

  return (
    <section
      className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card"
      aria-labelledby="recent-complaints-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
        <div className="min-w-0">
          <h2 id="recent-complaints-heading" className="text-base font-semibold text-fg">
            {t("dashboard.recentTitle")}
          </h2>
          <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">
            {t("dashboard.recentSubtitle")}
          </p>
        </div>
        <Button href="/complaints" variant="ghost" size="sm">
          {t("common.viewAll")}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      {/* Table – tablet and up */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="px-5 py-3">
                {t("dashboard.colTicketId")}
              </th>
              <th scope="col" className="px-5 py-3">
                {t("dashboard.colTitle")}
              </th>
              <th scope="col" className="hidden px-5 py-3 xl:table-cell">
                {t("dashboard.colCategory")}
              </th>
              <th scope="col" className="px-5 py-3">
                {t("dashboard.colSubmitted")}
              </th>
              <th scope="col" className="px-5 py-3">
                {t("dashboard.colStatus")}
              </th>
              <th scope="col" className="px-5 py-3 text-right">
                <span className="sr-only">{t("dashboard.colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {complaints.map((complaint) => (
              <tr
                key={complaint.id}
                className="transition-colors hover:bg-surface-elevated/60"
              >
                <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-info-text">
                  {complaint.id}
                </td>
                <td className="max-w-[260px] px-5 py-4">
                  <p className="truncate font-medium text-fg" title={complaint.title}>
                    {complaint.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-fg-muted xl:hidden">
                    {tCategory(complaint.category)}
                  </p>
                </td>
                <td className="hidden whitespace-nowrap px-5 py-4 text-fg-secondary xl:table-cell">
                  {tCategory(complaint.category)}
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-fg-secondary">
                  <time dateTime={complaint.submittedOn}>
                    {formatDate(complaint.submittedOn, locale)}
                  </time>
                </td>
                <td className="px-5 py-4">
                  <StatusBadge status={complaint.status} />
                </td>
                <td className="px-5 py-4 text-right">
                  <Button
                    href={`/complaints/${complaint.id}`}
                    variant="secondary"
                    size="sm"
                    ariaLabel={`${t("common.viewDetails")} ${complaint.id}`}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("common.viewDetails")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Card list – mobile */}
      <ul className="divide-y divide-border-subtle md:hidden">
        {complaints.map((complaint) => (
          <li key={complaint.id} className="space-y-3 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <span className="font-mono text-xs font-semibold text-info-text">
                {complaint.id}
              </span>
              <StatusBadge status={complaint.status} />
            </div>
            <div>
              <p className="font-medium leading-snug text-fg">{complaint.title}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
                <span>{tCategory(complaint.category)}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <time dateTime={complaint.submittedOn}>
                    {formatDate(complaint.submittedOn, locale)}
                  </time>
                </span>
              </div>
            </div>
            <Button
              href={`/complaints/${complaint.id}`}
              variant="secondary"
              size="sm"
              className="w-full"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              {t("common.viewDetails")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
