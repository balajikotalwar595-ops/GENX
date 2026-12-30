"use client";

import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { ComplaintStatus } from "@/types/dashboard";

const STATUS_STYLES: Record<ComplaintStatus, { badge: string; dot: string }> = {
  Pending: {
    badge: "bg-warning-soft text-warning-text ring-warning-ring",
    dot: "bg-warning-solid",
  },
  "In Progress": {
    badge: "bg-info-soft text-info-text ring-info-ring",
    dot: "bg-info-solid",
  },
  Resolved: {
    badge: "bg-accent-soft text-accent-text ring-accent-ring",
    dot: "bg-brand-500",
  },
  Rejected: {
    badge: "bg-danger-soft text-danger-text ring-danger-ring",
    dot: "bg-danger-solid",
  },
  Withdrawn: {
    badge: "bg-surface-elevated text-fg-secondary ring-border-subtle",
    dot: "bg-fg-muted",
  },
};

interface StatusBadgeProps {
  status: ComplaintStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const { tStatus } = useI18n();
  const style = STATUS_STYLES[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        style.badge,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {tStatus(status)}
    </span>
  );
}
