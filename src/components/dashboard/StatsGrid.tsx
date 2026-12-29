"use client";

import StatCard from "./StatCard";
import { useI18n } from "@/i18n/provider";
import type { StatItem } from "@/types/dashboard";

interface StatsGridProps {
  stats: StatItem[];
  rejectedCount?: number;
}

export default function StatsGrid({ stats, rejectedCount = 0 }: StatsGridProps) {
  const { t } = useI18n();
  const total = stats.find((stat) => stat.key === "total")?.value ?? 0;
  const resolved = stats.find((stat) => stat.key === "resolved")?.value ?? 0;
  const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;

  const helperFor = (key: StatItem["key"]): string => {
    switch (key) {
      case "total":
        return t("dashboard.statTotalHelper", { count: rejectedCount });
      case "pending":
        return t("dashboard.statPendingHelper");
      case "inProgress":
        return t("dashboard.statInProgressHelper");
      case "resolved":
        return t("dashboard.statResolvedHelper", { rate });
    }
  };

  return (
    <section aria-label={t("dashboard.statsAria")}>
      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:gap-5 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard
            key={stat.key}
            stat={stat}
            helperText={helperFor(stat.key)}
            percent={total > 0 ? Math.round((stat.value / total) * 100) : 0}
          />
        ))}
      </div>
    </section>
  );
}
