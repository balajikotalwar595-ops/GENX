"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, FilterX, Layers } from "lucide-react";
import { incidentStatusStyle, translateIncidentStatus } from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerIncidentItem } from "@/types/officer";

interface IncidentManagementTableProps {
  incidents: OfficerIncidentItem[];
}

export default function IncidentManagementTable({ incidents }: IncidentManagementTableProps) {
  const router = useRouter();
  const { t, tCategory } = useI18n();
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");

  const filtered = useMemo(() => {
    return incidents.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (status !== "all" && item.status !== status) return false;
      if (priority !== "all" && item.priority !== priority) return false;
      return true;
    });
  }, [incidents, category, status, priority]);

  const categoryOptions = [
    { value: "all", label: t("complaints.allCategories") },
    ...COMPLAINT_CATEGORIES.map((c) => ({ value: c, label: tCategory(c) })),
  ];

  const statusOptions = [
    { value: "all", label: t("complaints.allStatuses") },
    { value: "Suggested (Illustrative)", label: t("officerOps.incidentStatusSuggested") },
    { value: "Under Coordination (Mock)", label: t("officerOps.incidentStatusCoordination") },
    { value: "Awaiting Verification (Mock)", label: t("officerOps.incidentStatusVerification") },
    { value: "Closed (Mock)", label: t("officerOps.incidentStatusClosed") },
  ];

  const priorityOptions = [
    { value: "all", label: t("officer.allPriorities") },
    { value: "Critical", label: t("priority.critical") },
    { value: "High", label: t("priority.high") },
    { value: "Medium", label: t("priority.medium") },
    { value: "Low", label: t("priority.low") },
  ];

  const hasFilters = category !== "all" || status !== "all" || priority !== "all";

  const clear = (): void => {
    setCategory("all");
    setStatus("all");
    setPriority("all");
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectFilter
            id="inc-cat"
            label={t("complaints.categoryFilterAria")}
            value={category}
            onChange={setCategory}
            options={categoryOptions}
          />
          <SelectFilter
            id="inc-status"
            label={t("complaints.statusFilterAria")}
            value={status}
            onChange={setStatus}
            options={statusOptions}
          />
          <SelectFilter
            id="inc-priority"
            label={t("officer.priorityFilterAria")}
            value={priority}
            onChange={setPriority}
            options={priorityOptions}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-fg-muted">
          <p>
            {t("officerOps.showingPreviewOf", { shown: filtered.length, total: incidents.length })}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clear}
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
          title={t("officerOps.incidentEmptyTitle")}
          description={t("officerOps.incidentEmptyDesc")}
          action={
            <Button variant="secondary" onClick={clear}>
              {t("common.resetFilters")}
            </Button>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colIncidentId")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colIncidentTitle")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("dashboard.colCategory")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colAffectedWard")}
                  </th>
                  <th scope="col" className="px-5 py-3 text-center">
                    {t("officerOps.colRelatedCount")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.colPriority")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colIncidentStatus")}
                  </th>
                  <th scope="col" className="hidden px-5 py-3 xl:table-cell">
                    {t("officerOps.colSuggestedDept")}
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    {t("officerOps.colAction")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => router.push(`/officer/incidents/${item.id}`)}
                    className="cursor-pointer transition-colors hover:bg-surface-elevated/60"
                  >
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-info-text">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.id}
                      </span>
                    </td>
                    <td className="max-w-[260px] px-5 py-4">
                      <p className="truncate font-medium text-fg" title={item.title}>
                        {item.title}
                      </p>
                      <div
                        className="mt-1.5 flex flex-wrap gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {item.relatedGrievanceIds.map((gid) => (
                          <Link
                            key={gid}
                            href={`/officer/grievances/${gid}`}
                            className="rounded bg-info-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-info-text ring-1 ring-info-ring hover:opacity-80"
                          >
                            {gid}
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {tCategory(item.category)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-muted">
                      {item.ward}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-center">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-info-soft px-2 font-mono text-xs font-semibold text-info-text ring-1 ring-info-ring">
                        {item.relatedGrievanceIds.length}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <PriorityBadge priority={item.priority} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          incidentStatusStyle(item.status),
                        )}
                      >
                        {translateIncidentStatus(item.status, t)}
                      </span>
                    </td>
                    <td className="hidden max-w-[180px] truncate px-5 py-4 text-xs text-fg-secondary xl:table-cell">
                      {item.suggestedDepartment}
                    </td>
                    <td
                      className="whitespace-nowrap px-5 py-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        href={`/officer/incidents/${item.id}`}
                        variant="secondary"
                        size="sm"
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

          <ul className="divide-y divide-border-subtle md:hidden">
            {filtered.map((item) => (
              <li key={item.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-info-text">{item.id}</span>
                  <PriorityBadge priority={item.priority} />
                </div>
                <p className="text-sm font-medium text-fg">{item.title}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.relatedGrievanceIds.map((gid) => (
                    <Link
                      key={gid}
                      href={`/officer/grievances/${gid}`}
                      className="rounded bg-info-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-info-text ring-1 ring-info-ring"
                    >
                      {gid}
                    </Link>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  <span>{tCategory(item.category)}</span>
                  <span>·</span>
                  <span>{item.ward}</span>
                  <span>·</span>
                  <span className="font-medium text-info-text">
                    {item.relatedGrievanceIds.length} {t("officerOps.colRelatedCount")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                      incidentStatusStyle(item.status),
                    )}
                  >
                    {translateIncidentStatus(item.status, t)}
                  </span>
                  <Button href={`/officer/incidents/${item.id}`} variant="secondary" size="sm">
                    {t("common.viewDetails")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
