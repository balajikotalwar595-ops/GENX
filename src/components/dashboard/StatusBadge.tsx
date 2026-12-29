import { cn } from "@/lib/format";
import type { ComplaintStatus } from "@/types/dashboard";

const STATUS_STYLES: Record<ComplaintStatus, { badge: string; dot: string }> = {
  Pending: { badge: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  "In Progress": { badge: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  Resolved: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  Rejected: { badge: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};

interface StatusBadgeProps {
  status: ComplaintStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        style.badge,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {status}
    </span>
  );
}
