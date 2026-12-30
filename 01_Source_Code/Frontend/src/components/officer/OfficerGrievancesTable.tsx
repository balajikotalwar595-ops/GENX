"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, Calendar, Eye, FilterX, Layers, X } from "lucide-react";
import { translateWorkflowStatus, workflowStatusStyle } from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import { REAL_DEPARTMENTS } from "@/lib/departments";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem } from "@/types/officer";

type SortKey = "id" | "priority" | "submittedOn" | "workflowStatus";
type SortDir = "asc" | "desc";

const PRIORITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 } as const;

interface OfficerGrievancesTableProps {
  grievances: OfficerGrievanceItem[];
}

export default function OfficerGrievancesTable({ grievances }: OfficerGrievancesTableProps) {
  const router = useRouter();
  const { t, tCategory, locale } = useI18n();
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";

  const [department, setDepartment] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("submittedOn");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const toggleSort = (key: SortKey): void => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "submittedOn" ? "desc" : "asc");
    }
  };

  const departmentOptions = [
    { value: "all", label: t("officer.allDepartments") },
    ...Array.from(new Set([...REAL_DEPARTMENTS, ...grievances.map((g) => g.department)])).map(
      (dept) => ({ value: dept, label: dept }),
    ),
  ];

  const categoryOptions = [
    { value: "all", label: t("complaints.allCategories") },
    ...COMPLAINT_CATEGORIES.map((cat) => ({ value: cat, label: tCategory(cat) })),
  ];

  const priorityOptions = [
    { value: "all", label: t("officer.allPriorities") },
    { value: "Critical", label: t("priority.critical") },
    { value: "High", label: t("priority.high") },
    { value: "Medium", label: t("priority.medium") },
    { value: "Low", label: t("priority.low") },
  ];

  const statusOptions = [
    { value: "all", label: t("complaints.allStatuses") },
    { value: "Submitted", label: t("officerOps.wfSubmitted") },
    { value: "Under Review", label: t("officerOps.wfUnderReview") },
    { value: "Assigned", label: t("officerOps.wfAssigned") },
    { value: "In Progress", label: t("officerOps.wfInProgress") },
    { value: "Awaiting Verification", label: t("officerOps.wfAwaitingVerification") },
    { value: "Resolved", label: t("officerOps.wfResolved") },
    { value: "Rejected", label: t("officerOps.wfRejected") },
  ];

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = grievances.filter((item) => {
      if (department !== "all" && item.department !== department) return false;
      if (category !== "all" && item.category !== category) return false;
      if (priority !== "all" && item.priority !== priority) return false;
      if (status !== "all" && item.workflowStatus !== status) return false;
      if (q) {
        const hay =
          `${item.id} ${item.title} ${item.category} ${item.department} ${item.ward} ${item.incidentRef ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === "priority") return (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * mult;
      if (sortKey === "id") return a.id.localeCompare(b.id) * mult;
      if (sortKey === "workflowStatus") return a.workflowStatus.localeCompare(b.workflowStatus) * mult;
      return a.submittedOn.localeCompare(b.submittedOn) * mult;
    });
  }, [grievances, query, department, category, priority, status, sortKey, sortDir]);

  const hasFilters =
    Boolean(query.trim()) ||
    department !== "all" ||
    category !== "all" ||
    priority !== "all" ||
    status !== "all";

  const clearFilters = (): void => {
    setDepartment("all");
    setCategory("all");
    setPriority("all");
    setStatus("all");
    if (query) router.push("/officer/grievances");
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-info-text" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-info-text" aria-hidden="true" />
    );
  };

  return (
    <div className="space-y-5">
      <section
        className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5"
        aria-label={t("officer.searchAria")}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SelectFilter
            id="officer-dept-filter"
            label={t("officer.deptFilterAria")}
            value={department}
            onChange={setDepartment}
            options={departmentOptions}
          />
          <SelectFilter
            id="officer-category-filter"
            label={t("complaints.categoryFilterAria")}
            value={category}
            onChange={setCategory}
            options={categoryOptions}
          />
          <SelectFilter
            id="officer-priority-filter"
            label={t("officer.priorityFilterAria")}
            value={priority}
            onChange={setPriority}
            options={priorityOptions}
          />
          <SelectFilter
            id="officer-status-filter"
            label={t("complaints.statusFilterAria")}
            value={status}
            onChange={setStatus}
            options={statusOptions}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-fg-muted">
          <div className="flex flex-wrap items-center gap-2">
            <p>
              {t("officer.queueCountSummary", {
                shown: filteredAndSorted.length,
                total: grievances.length,
              })}
            </p>
            {query.trim() && (
              <button
                type="button"
                onClick={() => router.push("/officer/grievances")}
                className="inline-flex items-center gap-1 rounded-full border border-info-ring bg-info-soft px-2.5 py-0.5 text-[11px] font-medium text-info-text"
              >
                {t("officerOps.activeSearchFilter", { query: query.trim() })}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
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

      {filteredAndSorted.length === 0 ? (
        <EmptyState
          title={t("officer.emptyQueueTitle")}
          description={t("officer.emptyQueueDesc")}
          action={
            <Button variant="secondary" onClick={clearFilters}>
              {t("common.resetFilters")}
            </Button>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[840px] text-left text-sm">
              <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("id")}
                      className="inline-flex items-center gap-1 uppercase hover:text-fg"
                    >
                      {t("complaints.colTicket")}
                      {renderSortIcon("id")}
                    </button>
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officer.colGrievance")}
                  </th>
                  <th scope="col" className="hidden px-5 py-3 xl:table-cell">
                    {t("officer.colDeptAssignment")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("priority")}
                      className="inline-flex items-center gap-1 uppercase hover:text-fg"
                    >
                      {t("complaints.colPriority")}
                      {renderSortIcon("priority")}
                    </button>
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("submittedOn")}
                      className="inline-flex items-center gap-1 uppercase hover:text-fg"
                    >
                      {t("dashboard.colSubmitted")}
                      {renderSortIcon("submittedOn")}
                    </button>
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("workflowStatus")}
                      className="inline-flex items-center gap-1 uppercase hover:text-fg"
                    >
                      {t("dashboard.colStatus")}
                      {renderSortIcon("workflowStatus")}
                    </button>
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    <span className="sr-only">{t("dashboard.colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredAndSorted.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => router.push(`/officer/grievances/${item.id}`)}
                    className="cursor-pointer transition-colors hover:bg-surface-elevated/60"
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
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate font-medium text-fg" title={item.title}>
                          {item.title}
                        </p>
                        {item.isOverdue && (
                          <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-semibold text-warning-text ring-1 ring-warning-ring">
                            {t("officerOps.overdueBadge")}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-fg-muted">
                        {tCategory(item.category)} · {item.ward}
                      </p>
                    </td>
                    <td className="hidden px-5 py-4 xl:table-cell">
                      <p className="text-xs font-medium text-fg-secondary">{item.department}</p>
                      <p className="mt-0.5 text-[11px] text-fg-muted">
                        {item.workflowStatus === "Submitted"
                          ? t("officer.unassignedLabel")
                          : t("officer.noRealOfficerLabel")}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <PriorityBadge priority={item.priority} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      <time dateTime={item.submittedOn}>
                        {formatDate(item.submittedOn, locale)}
                      </time>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          workflowStatusStyle(item.workflowStatus),
                        )}
                      >
                        {translateWorkflowStatus(item.workflowStatus, t)}
                      </span>
                    </td>
                    <td
                      className="whitespace-nowrap px-5 py-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        href={`/officer/grievances/${item.id}`}
                        variant="secondary"
                        size="sm"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("common.openCase")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-border-subtle md:hidden">
            {filteredAndSorted.map((item) => (
              <li key={item.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-info-text">
                      {item.id}
                    </span>
                    <PriorityBadge priority={item.priority} />
                    {item.isOverdue && (
                      <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-semibold text-warning-text ring-1 ring-warning-ring">
                        {t("officerOps.overdueBadge")}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                      workflowStatusStyle(item.workflowStatus),
                    )}
                  >
                    {translateWorkflowStatus(item.workflowStatus, t)}
                  </span>
                </div>

                <div>
                  <p className="font-medium leading-snug text-fg">{item.title}</p>
                  <p className="mt-1 text-xs text-fg-muted">{item.department}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-fg-muted">
                    <span>{item.ward}</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <time dateTime={item.submittedOn}>
                        {formatDate(item.submittedOn, locale)}
                      </time>
                    </span>
                  </div>
                </div>

                <Button
                  href={`/officer/grievances/${item.id}`}
                  variant="secondary"
                  size="sm"
                  className="w-full"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("officer.openCasePreview")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
