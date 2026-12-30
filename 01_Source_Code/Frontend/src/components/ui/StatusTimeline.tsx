"use client";

import { Check, Circle, Clock, X } from "lucide-react";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { TimelineEntry } from "@/types/dashboard";

interface StatusTimelineProps {
  entries: TimelineEntry[];
}

export default function StatusTimeline({ entries }: StatusTimelineProps) {
  const { locale } = useI18n();

  return (
    <ol className="relative space-y-5">
      {entries.map((entry, idx) => {
        const isLast = idx === entries.length - 1;
        return (
          <li key={entry.id} className="relative flex gap-4">
            {!isLast && (
              <span
                className={cn(
                  "absolute left-[15px] top-8 h-[calc(100%-0.5rem)] w-px",
                  entry.state === "completed" ? "bg-brand-500/50" : "bg-border-strong",
                )}
                aria-hidden="true"
              />
            )}

            <span
              className={cn(
                "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border",
                entry.state === "completed" && "border-brand-600 bg-brand-600 text-white",
                entry.state === "current" &&
                  "border-info-solid bg-info-soft text-info-text ring-4 ring-info-ring/50",
                entry.state === "upcoming" && "border-border-strong bg-surface text-fg-muted",
                entry.state === "rejected" &&
                  "border-danger-solid bg-danger-soft text-danger-text",
              )}
            >
              {entry.state === "completed" && <Check className="h-4 w-4" aria-hidden="true" />}
              {entry.state === "current" && <Clock className="h-4 w-4" aria-hidden="true" />}
              {entry.state === "upcoming" && <Circle className="h-3 w-3" aria-hidden="true" />}
              {entry.state === "rejected" && <X className="h-4 w-4" aria-hidden="true" />}
            </span>

            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p
                  className={cn(
                    "text-sm font-semibold",
                    entry.state === "upcoming" ? "text-fg-muted" : "text-fg",
                  )}
                >
                  {entry.label}
                </p>
                {entry.date && (
                  <time dateTime={entry.date} className="text-xs font-medium text-fg-muted">
                    {formatDate(entry.date, locale)}
                  </time>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-fg-secondary sm:text-sm">
                {entry.description}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
