import { CircleCheck, Clock, FolderOpen, LoaderCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import type { StatItem, StatTone } from "@/types/dashboard";

const ICONS: Record<StatItem["key"], LucideIcon> = {
  total: FolderOpen,
  pending: Clock,
  inProgress: LoaderCircle,
  resolved: CircleCheck,
};

const TONES: Record<StatTone, { icon: string; bar: string; helper: string }> = {
  brand: { icon: "bg-brand-50 text-brand-600 ring-brand-100", bar: "bg-brand-500", helper: "text-brand-700" },
  amber: { icon: "bg-amber-50 text-amber-600 ring-amber-100", bar: "bg-amber-400", helper: "text-amber-700" },
  sky: { icon: "bg-sky-50 text-sky-600 ring-sky-100", bar: "bg-sky-500", helper: "text-sky-700" },
  emerald: { icon: "bg-emerald-50 text-emerald-600 ring-emerald-100", bar: "bg-emerald-500", helper: "text-emerald-700" },
};

interface StatCardProps {
  stat: StatItem;
  /** Share of total, 0–100, used for the progress bar. */
  percent: number;
}

export default function StatCard({ stat, percent }: StatCardProps) {
  const Icon = ICONS[stat.key];
  const tone = TONES[stat.tone];

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-500">{stat.label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{stat.value}</p>
        </div>
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1", tone.icon)}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${percent}%` }} />
      </div>
      <p className={cn("mt-2 text-xs font-medium", tone.helper)}>{stat.helper}</p>
    </article>
  );
}
