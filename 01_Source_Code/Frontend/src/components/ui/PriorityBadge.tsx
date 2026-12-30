"use client";

import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintPriority } from "@/types/dashboard";

const PRIORITY_STYLES: Record<ComplaintPriority, string> = {
  Low: "bg-surface-elevated text-fg-secondary ring-border-subtle",
  Medium: "bg-info-soft text-info-text ring-info-ring",
  High: "bg-warning-soft text-warning-text ring-warning-ring",
  Critical: "bg-danger-soft text-danger-text ring-danger-ring",
};

interface PriorityBadgeProps {
  priority: ComplaintPriority;
}

export default function PriorityBadge({ priority }: PriorityBadgeProps) {
  const { tPriority } = useI18n();

  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        PRIORITY_STYLES[priority],
      )}
    >
      {tPriority(priority)}
    </span>
  );
}
