"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Calendar, Eye, FilterX, Layers, Plus, Ticket, Trash2 } from "lucide-react";
import StatusBadge from "@/components/dashboard/StatusBadge";
import TicketDetailsModal from "@/components/citizen/TicketDetailsModal";
import PriorityBadge from "@/components/ui/PriorityBadge";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import EmptyState from "@/components/ui/EmptyState";
import { SearchInput, SelectFilter } from "@/components/ui/SearchAndFilters";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import {
  COMPLAINTS_UPDATED_EVENT,
  deleteComplaintViaApi,
  fetchComplaintsFromApi,
  getTicketCode,
  hideSampleComplaint,
  loadDeletedSampleIds,
  mergeDbAndSampleComplaints,
} from "@/lib/complaintStore";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintDetail } from "@/types/dashboard";

interface ComplaintsExplorerProps {
  complaints: ComplaintDetail[];
}

export default function ComplaintsExplorer({ complaints }: ComplaintsExplorerProps) {
  const { t, tCategory, locale } = useI18n();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [submittedComplaints, setSubmittedComplaints] = useState<ComplaintDetail[]>([]);
  const [deletedSampleIds, setDeletedSampleIds] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<ComplaintDetail | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [selectedTicket, setSelectedTicket] = useState<ComplaintDetail | null>(null);
  const [query, setQuery] = useState<string>(initialQuery);
  const [status, setStatus] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [sort, setSort] = useState<string>("newest");

  useEffect(() => {
    let active = true;
    const sync = async (): Promise<void> => {
      const dbRows = await fetchComplaintsFromApi();
      if (!active) return;
      setSubmittedComplaints(dbRows);
      setDeletedSampleIds(loadDeletedSampleIds());
    };
    void sync();
    window.addEventListener(COMPLAINTS_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      active = false;
      window.removeEventListener(COMPLAINTS_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const submittedIdSet = useMemo(
    () => new Set(submittedComplaints.map((item) => item.id)),
    [submittedComplaints],
  );

  const visibleComplaints = useMemo(
    () => mergeDbAndSampleComplaints(submittedComplaints, complaints, deletedSampleIds),
    [submittedComplaints, complaints, deletedSampleIds],
  );

  const handleConfirmDelete = async (): Promise<void> => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (submittedIdSet.has(pendingDelete.id)) {
        const ok = await deleteComplaintViaApi(pendingDelete.id, pendingDelete.title);
        if (ok) {
          setSubmittedComplaints((prev) => prev.filter((item) => item.id !== pendingDelete.id));
        }
      } else {
        setDeletedSampleIds(hideSampleComplaint(pendingDelete.id));
      }
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const statusOptions = [
    { value: "all", label: t("complaints.allStatuses") },
    { value: "Pending", label: t("status.pending") },
    { value: "In Progress", label: t("status.inProgress") },
    { value: "Resolved", label: t("status.resolved") },
    { value: "Rejected", label: t("status.rejected") },
  ];

  const categoryOptions = [
    { value: "all", label: t("complaints.allCategories") },
    ...COMPLAINT_CATEGORIES.map((item) => ({ value: item, label: tCategory(item) })),
  ];

  const sortOptions = [
    { value: "newest", label: t("complaints.sortNewest") },
    { value: "oldest", label: t("complaints.sortOldest") },
    { value: "id", label: t("complaints.sortId") },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = visibleComplaints.filter((item) => {
      if (status !== "all" && item.status !== status) return false;
      if (category !== "all" && item.category !== category) return false;
      if (q) {
        const haystack =
          `${item.id} ${getTicketCode(item)} ${item.title} ${item.category} ${item.ward} ${item.incidentRef ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "oldest") return a.submittedOn.localeCompare(b.submittedOn);
      if (sort === "id") return a.id.localeCompare(b.id);
      return b.submittedOn.localeCompare(a.submittedOn);
    });
  }, [visibleComplaints, query, status, category, sort]);

  const hasFilters = Boolean(query.trim()) || status !== "all" || category !== "all";

  const clearFilters = (): void => {
    setQuery("");
    setStatus("all");
    setCategory("all");
    setSort("newest");
  };

  return (
    <div className="space-y-5">
      <section
        className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5"
        aria-label={t("complaints.searchAria")}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder={t("complaints.searchPlaceholder")}
            ariaLabel={t("complaints.searchAria")}
            className="md:col-span-2 xl:col-span-5"
          />
          <SelectFilter
            id="citizen-status-filter"
            label={t("complaints.statusFilterAria")}
            value={status}
            onChange={setStatus}
            options={statusOptions}
            className="xl:col-span-2"
          />
          <SelectFilter
            id="citizen-category-filter"
            label={t("complaints.categoryFilterAria")}
            value={category}
            onChange={setCategory}
            options={categoryOptions}
            className="xl:col-span-3"
          />
          <SelectFilter
            id="citizen-sort"
            label={t("complaints.sortAria")}
            value={sort}
            onChange={setSort}
            options={sortOptions}
            className="xl:col-span-2"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-fg-muted">
          <p>{t("complaints.countSummary", { shown: filtered.length, total: visibleComplaints.length })}</p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 font-medium text-info-text hover:underline"
            >
              <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
              {t("common.clearFilters")}
            </button>
          )}
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("complaints.emptyTitle")}
          description={t("complaints.emptyDesc")}
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant="secondary" onClick={clearFilters}>
                {t("common.clearFilters")}
              </Button>
              <Button href="/complaints/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("dashboard.submitCta")}
              </Button>
            </div>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.colTicket")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.colIssue")}
                  </th>
                  <th scope="col" className="hidden px-5 py-3 lg:table-cell">
                    {t("complaints.colCategoryWard")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.colPriority")}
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
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-surface-elevated/60"
                  >
                    <td className="whitespace-nowrap px-5 py-4">
                      <span className="block font-mono text-xs font-semibold text-info-text">
                        {item.id}
                      </span>
                      {item.incidentRef && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-fg-muted">
                          <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                          {item.incidentRef}
                        </span>
                      )}
                    </td>
                    <td className="max-w-[260px] px-5 py-4">
                      <p className="truncate font-medium text-fg" title={item.title}>
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-fg-muted lg:hidden">
                        {tCategory(item.category)} · {item.ward}
                      </p>
                    </td>
                    <td className="hidden px-5 py-4 lg:table-cell">
                      <p className="text-sm text-fg-secondary">{tCategory(item.category)}</p>
                      <p className="mt-0.5 text-xs text-fg-muted">{item.ward}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <PriorityBadge priority={item.priority} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-fg-secondary">
                      <time dateTime={item.submittedOn}>{formatDate(item.submittedOn, locale)}</time>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(item)}
                        title="View full complaint data for this Ticket ID"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-accent-ring bg-accent-soft px-2.5 py-1 font-mono text-xs font-semibold text-accent-text transition-colors hover:opacity-90"
                      >
                        <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {getTicketCode(item)}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          href={
                            submittedIdSet.has(item.id)
                              ? `/track?id=${encodeURIComponent(item.id)}`
                              : `/complaints/${item.id}`
                          }
                          variant="secondary"
                          size="sm"
                          ariaLabel={`${t("common.viewDetails")} ${item.id}`}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("common.details")}
                        </Button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label={`Delete complaint ${item.id}`}
                          title="Delete complaint"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface text-fg-muted transition-colors hover:border-danger-ring hover:bg-danger-soft hover:text-danger-text"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-border-subtle md:hidden">
            {filtered.map((item) => (
              <li key={item.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-info-text">
                      {item.id}
                    </span>
                    <PriorityBadge priority={item.priority} />
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <StatusBadge status={item.status} />
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-accent-ring bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-text"
                    >
                      <Ticket className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {getTicketCode(item)}
                    </button>
                  </div>
                </div>

                <div>
                  <p className="font-medium leading-snug text-fg">{item.title}</p>
                  <p className="mt-1 text-xs text-fg-muted">
                    {tCategory(item.category)} · {item.ward}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-fg-muted">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <time dateTime={item.submittedOn}>
                        {formatDate(item.submittedOn, locale)}
                      </time>
                    </span>
                    {item.incidentRef && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <Layers className="h-3 w-3 text-info-text" aria-hidden="true" />
                        {item.incidentRef}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    href={
                      submittedIdSet.has(item.id)
                        ? `/track?id=${encodeURIComponent(item.id)}`
                        : `/complaints/${item.id}`
                    }
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("common.viewDetails")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(item)}
                    aria-label={`Delete complaint ${item.id}`}
                    title="Delete complaint"
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-danger-ring bg-danger-soft px-3 text-xs font-semibold text-danger-text transition-colors hover:opacity-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <TicketDetailsModal
        complaint={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />

      <Dialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Delete Complaint?"
        description="This complaint will be removed from your My Complaints list."
      >
        {pendingDelete && (
          <div className="space-y-4 text-sm text-fg-secondary">
            <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5 text-xs">
              <p className="font-mono font-semibold text-info-text">{pendingDelete.id}</p>
              <p className="mt-1 font-semibold text-fg">{pendingDelete.title}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button type="button" variant="secondary" onClick={() => setPendingDelete(null)}>
                Cancel
              </Button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-danger-solid px-4 text-sm font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
