import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";

export type OfficerStatTone = "neutral" | "green" | "orange" | "blue" | "red";

const TONE_CLASSES: Record<OfficerStatTone, string> = {
  neutral: "bg-surface-elevated text-fg-secondary ring-border-subtle",
  green: "bg-accent-soft text-accent-text ring-accent-ring",
  orange: "bg-warning-soft text-warning-text ring-warning-ring",
  blue: "bg-info-soft text-info-text ring-info-ring",
  red: "bg-danger-soft text-danger-text ring-danger-ring",
};

interface OfficerStatCardProps {
  label: string;
  value: number;
  context: string;
  Icon: LucideIcon;
  tone: OfficerStatTone;
}

export default function OfficerStatCard({
  label,
  value,
  context,
  Icon,
  tone,
}: OfficerStatCardProps) {
  return (
    <article className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card transition-colors hover:border-border-strong sm:p-5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-fg sm:text-3xl">{value}</p>
        </div>
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1",
            TONE_CLASSES[tone],
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2.5 text-xs text-fg-muted">{context}</p>
    </article>
  );
}
