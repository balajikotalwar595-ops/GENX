"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { translateVerificationOutcome, verificationOutcomeStyle } from "./officerLabels";
import StatusBadge from "@/components/dashboard/StatusBadge";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ResolutionHistoryItem } from "@/types/officer";

interface ResolutionHistoryTableProps {
  items: ResolutionHistoryItem[];
}

export default function ResolutionHistoryTable({ items }: ResolutionHistoryTableProps) {
  const { t, locale } = useI18n();
  const [finalStatus, setFinalStatus] = useState<string>("all");
  const [department, setDepartment] = useState<string>("all");

  const departments = Array.from(new Set(items.map((item) => item.department)));

  const statusOptions = [
    { value: "all", label: t("complaints.allStatuses") },
    { value: "Resolved", label: t("status.resolved") },
    { value: "Rejected", label: t("status.rejected") },
  ];

  const deptOptions = [
    { value: "all", label: t("officer.allDepartments") },
    ...departments.map((d) => ({ value: d, label: d })),
  ];

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (finalStatus !== "all" && item.finalStatus !== finalStatus) return false;
      if (department !== "all" && item.department !== department) return false;
      return true;
    });
  }, [items, finalStatus, department]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectFilter
            id="hist-dept"
            label={t("officer.deptFilterAria")}
            value={department}
            onChange={setDepartment}
            options={deptOptions}
          />
          <SelectFilter
            id="hist-status"
            label={t("officerOps.colFinalStatus")}
            value={finalStatus}
            onChange={setFinalStatus}
            options={statusOptions}
          />
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("officerOps.historyEmptyTitle")}
          description={t("officerOps.historyEmptyDesc")}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFinalStatus("all");
                setDepartment("all");
              }}
            >
              {t("common.clearFilters")}
            </Button>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-surface-elevated text-xs font-semibold uppercase tracking-wide text-fg-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    {t("dashboard.colTicketId")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colResolutionSummary")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("complaints.departmentLabel")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colResolutionDate")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colVerificationOutcome")}
                  </th>
                  <th scope="col" className="px-5 py-3">
                    {t("officerOps.colFinalStatus")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-elevated/50">
                    <td className="whitespace-nowrap px-5 py-4">
                      <Link
                        href={`/officer/grievances/${item.id}`}
                        className="font-mono text-xs font-semibold text-info-text hover:underline"
                      >
                        {item.id}
                      </Link>
                    </td>
                    <td className="max-w-[280px] px-5 py-4">
                      <p className="truncate font-medium text-fg">{item.title}</p>
                      <p className="mt-0.5 text-xs text-fg-muted">{item.resolutionSummary}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {item.department}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-fg-secondary">
                      {formatDate(item.resolutionDate, locale)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          verificationOutcomeStyle(item.verificationOutcome),
                        )}
                      >
                        {translateVerificationOutcome(item.verificationOutcome, t)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={item.finalStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-border-subtle md:hidden">
            {filtered.map((item) => (
              <li key={item.id} className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/officer/grievances/${item.id}`}
                    className="font-mono text-xs font-semibold text-info-text"
                  >
                    {item.id}
                  </Link>
                  <StatusBadge status={item.finalStatus} />
                </div>
                <p className="text-sm font-medium text-fg">{item.title}</p>
                <p className="text-xs text-fg-muted">{item.resolutionSummary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-secondary">
                  <span>{formatDate(item.resolutionDate, locale)}</span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                      verificationOutcomeStyle(item.verificationOutcome),
                    )}
                  >
                    {translateVerificationOutcome(item.verificationOutcome, t)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
