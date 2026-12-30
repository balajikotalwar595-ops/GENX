"use client";

import { CircleCheck, Clock, FolderOpen, LoaderCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { StatItem, StatTone } from "@/types/dashboard";

const ICONS: Record<StatItem["key"], LucideIcon> = {
  total: FolderOpen,
  pending: Clock,
  inProgress: LoaderCircle,
  resolved: CircleCheck,
};

const TONES: Record<StatTone, { icon: string; bar: string; helper: string }> = {
  brand: {
    icon: "bg-accent-soft text-accent-text ring-accent-ring",
    bar: "bg-brand-600 dark:bg-brand-400",
    helper: "text-fg-muted",
  },
  amber: {
    icon: "bg-warning-soft text-warning-text ring-warning-ring",
    bar: "bg-warning-solid",
    helper: "text-warning-text",
  },
  sky: {
    icon: "bg-info-soft text-info-text ring-info-ring",
    bar: "bg-info-solid",
    helper: "text-info-text",
  },
  emerald: {
    icon: "bg-accent-soft text-accent-text ring-accent-ring",
    bar: "bg-brand-500",
    helper: "text-accent-text",
  },
};

const LABEL_KEYS: Record<StatItem["key"], string> = {
  total: "dashboard.statTotal",
  pending: "dashboard.statPending",
  inProgress: "dashboard.statInProgress",
  resolved: "dashboard.statResolved",
};

interface StatCardProps {
  stat: StatItem;
  percent: number;
  helperText?: string;
}

export default function StatCard({ stat, percent, helperText }: StatCardProps) {
  const { t } = useI18n();
  const Icon = ICONS[stat.key];
  const tone = TONES[stat.tone];

  return (
    <article className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card transition-colors hover:border-border-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-fg-muted">{t(LABEL_KEYS[stat.key])}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-fg">{stat.value}</p>
        </div>
        <span
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1",
            tone.icon,
          )}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle" aria-hidden="true">
        <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${percent}%` }} />
      </div>
      <p className={cn("mt-2 text-xs font-medium", tone.helper)}>{helperText ?? stat.helper}</p>
    </article>
  );
}
