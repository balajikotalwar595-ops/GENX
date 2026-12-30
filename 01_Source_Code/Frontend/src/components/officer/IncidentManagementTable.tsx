"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown, Eye, FilterX, Layers } from "lucide-react";
import { incidentStatusStyle, translateIncidentStatus } from "./officerLabels";
import PriorityBadge from "@/components/ui/PriorityBadge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerIncidentItem } from "@/types/officer";

interface IncidentManagementTableProps {
  incidents: OfficerIncidentItem[];
}

export default function IncidentManagementTable({ incidents }: IncidentManagementTableProps) {
  const { t, tCategory, locale } = useI18n();
  const [category, setCategory] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleExpand = (id: string): void => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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

  const renderLinkedList = (item: OfficerIncidentItem) => {
    const entries: Array<{
      id: string;
      title: string;
      status: string;
      submittedOn: string;
      matchPercent?: number;
    }> =
      item.linkedComplaints && item.linkedComplaints.length > 0
        ? item.linkedComplaints
        : item.relatedGrievanceIds.map((gid) => ({
            id: gid,
            title: gid,
            status: "Linked",
            submittedOn: item.detectedOn,
          }));

    return (
      <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
        {entries.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href={`/officer/grievances/${encodeURIComponent(c.id)}`}
                  className="font-mono text-sm font-semibold text-info-text hover:underline"
                >
                  {c.id}
                </Link>
                <span className="rounded-full bg-surface-elevated px-2.5 py-0.5 text-xs font-medium text-fg-secondary">
                  {c.status}
                </span>
                {c.matchPercent !== undefined && (
                  <span className="rounded-full bg-warning-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-warning-text">
                    {c.matchPercent}% {t("officerUx.matchLabel")}
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-sm text-fg">{c.title}</p>
            </div>
            <span className="shrink-0 text-xs text-fg-muted">
              {formatDate(c.submittedOn, locale)}
            </span>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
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
        <section className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          {filtered.map((item) => {
            const expanded = expandedIds.has(item.id);
            return (
              <div key={item.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-info-text">
                        <Layers className="h-4 w-4" aria-hidden="true" />
                        {item.id}
                      </span>
                      <PriorityBadge priority={item.priority} />
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          incidentStatusStyle(item.status),
                        )}
                      >
                        {translateIncidentStatus(item.status, t)}
                      </span>
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-fg">{item.title}</h3>
                    <p className="text-sm text-fg-secondary">
                      {tCategory(item.category)} · {item.ward} · {item.suggestedDepartment}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => toggleExpand(item.id)}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated px-3.5 text-sm font-medium text-fg transition-colors hover:border-border-strong"
                    >
                      <span>
                        {t("officerUx.linkedCountBtn", { count: item.relatedGrievanceIds.length })}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 text-fg-muted transition-transform duration-200",
                          expanded && "rotate-180",
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    <Button href={`/officer/incidents/${item.id}`} variant="secondary" size="sm">
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      {t("common.viewDetails")}
                    </Button>
                  </div>
                </div>

                {expanded && <div className="mt-4">{renderLinkedList(item)}</div>}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
