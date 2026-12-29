"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { FilterX } from "lucide-react";
import { SEVERITY_COLORS } from "./hotspotClustering";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";
import { MOCK_REFERENCE_DATE_ISO } from "@/data/officer";
import { useI18n } from "@/i18n/provider";
import type { ComplaintPriority } from "@/types/dashboard";
import type { OfficerGrievanceItem } from "@/types/officer";

const HotspotMapInner = dynamic(() => import("./HotspotMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center rounded-xl border border-border-subtle bg-surface-elevated text-xs text-fg-muted sm:h-96">
      Loading area hotspot map...
    </div>
  ),
});

interface HotspotMapViewProps {
  grievances: OfficerGrievanceItem[];
  compact?: boolean;
}

const REF_MS = Date.parse(`${MOCK_REFERENCE_DATE_ISO}T23:59:59Z`);

export default function HotspotMapView({ grievances, compact = false }: HotspotMapViewProps) {
  const { t, tCategory } = useI18n();
  const [severity, setSeverity] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [days, setDays] = useState<string>("all");

  const filtered = useMemo(() => {
    return grievances.filter((item) => {
      if (severity !== "all" && item.priority !== severity) return false;
      if (category !== "all" && item.category !== category) return false;
      if (days !== "all") {
        const ageDays = (REF_MS - Date.parse(`${item.submittedOn}T00:00:00Z`)) / 86400_000;
        if (ageDays > Number(days)) return false;
      }
      return true;
    });
  }, [grievances, severity, category, days]);

  const wardDistribution = useMemo(() => {
    const map = filtered.reduce<Record<string, number>>((acc, g) => {
      acc[g.ward] = (acc[g.ward] ?? 0) + 1;
      return acc;
    }, {});
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const maxWard = Math.max(1, ...wardDistribution.map(([, c]) => c));

  const legendItems: ComplaintPriority[] = ["Low", "Medium", "High", "Critical"];

  if (compact) {
    return (
      <div className="space-y-3">
        <HotspotMapInner grievances={grievances} compact />
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-fg-secondary">
          {legendItems.map((sev) => (
            <span key={sev} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: SEVERITY_COLORS[sev].fill }}
                aria-hidden="true"
              />
              {t(SEVERITY_COLORS[sev].labelKey)}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const severityOptions = [
    { value: "all", label: t("officerOps.allSeverities") },
    { value: "Low", label: t("officerOps.legendLow") },
    { value: "Medium", label: t("officerOps.legendMedium") },
    { value: "High", label: t("officerOps.legendHigh") },
    { value: "Critical", label: t("officerOps.legendCritical") },
  ];

  const categoryOptions = [
    { value: "all", label: t("complaints.allCategories") },
    ...COMPLAINT_CATEGORIES.map((c) => ({ value: c, label: tCategory(c) })),
  ];

  const timeOptions = [
    { value: "all", label: t("officerOps.timeAll") },
    { value: "7", label: t("officerOps.time7") },
    { value: "14", label: t("officerOps.time14") },
    { value: "30", label: t("officerOps.time30") },
  ];

  const hasFilters = severity !== "all" || category !== "all" || days !== "all";

  return (
    <div className="space-y-5">
      {/* Page-specific filters (no duplicate search bar) */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectFilter
            id="hotspot-severity"
            label={t("officerOps.severityFilterAria")}
            value={severity}
            onChange={setSeverity}
            options={severityOptions}
          />
          <SelectFilter
            id="hotspot-category"
            label={t("complaints.categoryFilterAria")}
            value={category}
            onChange={setCategory}
            options={categoryOptions}
          />
          <SelectFilter
            id="hotspot-time"
            label={t("officerOps.timeFilterAria")}
            value={days}
            onChange={setDays}
            options={timeOptions}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-fg-muted">
          <p>
            {t("officerOps.showingPreviewOf", { shown: filtered.length, total: grievances.length })}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSeverity("all");
                setCategory("all");
                setDays("all");
              }}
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
          title={t("officerOps.hotspotsEmptyTitle")}
          description={t("officerOps.hotspotsEmptyDesc")}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSeverity("all");
                setCategory("all");
                setDays("all");
              }}
            >
              {t("common.resetFilters")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {/* Map + Legend */}
          <div className="space-y-4 xl:col-span-2">
            <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
              <HotspotMapInner grievances={filtered} />

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-subtle pt-3 text-xs text-fg-secondary">
                <span className="font-semibold text-fg">{t("officerOps.legendTitle")}:</span>
                {legendItems.map((sev) => (
                  <span key={sev} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: SEVERITY_COLORS[sev].fill }}
                      aria-hidden="true"
                    />
                    {t(SEVERITY_COLORS[sev].labelKey)}
                  </span>
                ))}
                <span className="text-fg-muted">· {t("officerOps.legendCluster")}</span>
              </div>
            </section>
          </div>

          {/* Ward / Area Distribution */}
          <aside className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card">
            <h2 className="text-base font-semibold text-fg">
              {t("officerOps.wardDistributionTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.wardDistributionDesc")}</p>

            <ul className="mt-5 space-y-3.5">
              {wardDistribution.map(([ward, count]) => (
                <li key={ward} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-fg-secondary">{ward}</span>
                    <span className="shrink-0 font-mono font-semibold text-fg">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full rounded-full bg-info-solid"
                      style={{ width: `${Math.round((count / maxWard) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </div>
  );
}
