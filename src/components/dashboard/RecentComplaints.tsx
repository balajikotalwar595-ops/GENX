"use client";

import { useState } from "react";
import { ArrowRight, Calendar, Eye, Plus, Ticket } from "lucide-react";
import StatusBadge from "./StatusBadge";
import TicketDetailsModal from "@/components/citizen/TicketDetailsModal";
import Button from "@/components/ui/Button";
import { getTicketCode } from "@/lib/complaintStore";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintDetail } from "@/types/dashboard";

interface RecentComplaintsProps {
  complaints: ComplaintDetail[];
  submittedIds?: Set<string>;
}

export default function RecentComplaints({
  complaints,
  submittedIds,
}: RecentComplaintsProps) {
  const { t, tCategory, locale } = useI18n();
  const [selectedTicket, setSelectedTicket] = useState<ComplaintDetail | null>(null);

  const detailsHref = (id: string): string =>
    submittedIds?.has(id) ? `/track?id=${encodeURIComponent(id)}` : `/complaints/${id}`;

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

      {complaints.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <p className="font-serif text-lg font-semibold text-fg">No complaints yet</p>
          <p className="max-w-sm text-xs text-fg-muted">
            Submit your first civic complaint to see live status updates and tracking here.
          </p>
          <Button href="/complaints/new" size="sm" className="mt-1">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("dashboard.submitCta")}
          </Button>
        </div>
      ) : (
        <>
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
                  <th scope="col" className="px-5 py-3">
                    Ticket ID
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    <span className="sr-only">{t("dashboard.colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {complaints.map((complaint) => {
                  const isNew = submittedIds?.has(complaint.id);
                  return (
                    <tr
                      key={complaint.id}
                      className="transition-colors hover:bg-surface-elevated/60"
                    >
                      <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-info-text">
                        <span className="inline-flex items-center gap-1.5">
                          {complaint.id}
                          {isNew && (
                            <span className="rounded bg-brand-600 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-white">
                              New
                            </span>
                          )}
                        </span>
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
                      <td className="whitespace-nowrap px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedTicket(complaint)}
                          title="View full complaint data for this Ticket ID"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-accent-ring bg-accent-soft px-2.5 py-1 font-mono text-xs font-semibold text-accent-text transition-colors hover:opacity-90"
                        >
                          <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {getTicketCode(complaint)}
                        </button>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button
                          href={detailsHref(complaint.id)}
                          variant="secondary"
                          size="sm"
                          ariaLabel={`${t("common.viewDetails")} ${complaint.id}`}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("common.viewDetails")}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Card list – mobile */}
          <ul className="divide-y divide-border-subtle md:hidden">
            {complaints.map((complaint) => {
              const isNew = submittedIds?.has(complaint.id);
              return (
                <li key={complaint.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-info-text">
                      {complaint.id}
                      {isNew && (
                        <span className="rounded bg-brand-600 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-white">
                          New
                        </span>
                      )}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <StatusBadge status={complaint.status} />
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(complaint)}
                        className="inline-flex items-center gap-1 rounded-md border border-accent-ring bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-text"
                      >
                        <Ticket className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {getTicketCode(complaint)}
                      </button>
                    </div>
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
                    href={detailsHref(complaint.id)}
                    variant="secondary"
                    size="sm"
                    className="w-full"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("common.viewDetails")}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <TicketDetailsModal
        complaint={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />
    </section>
  );
}
