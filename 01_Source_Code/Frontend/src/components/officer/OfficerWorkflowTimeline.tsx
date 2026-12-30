"use client";

import { Check, Circle, Clock, X } from "lucide-react";
import { translateWorkflowStatus } from "./officerLabels";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerWorkflowStatus } from "@/types/officer";

const LIFECYCLE_STAGES: readonly OfficerWorkflowStatus[] = [
  "Submitted",
  "Under Review",
  "Assigned",
  "In Progress",
  "Awaiting Verification",
  "Resolved",
] as const;

interface OfficerWorkflowTimelineProps {
  currentStatus: OfficerWorkflowStatus;
}

export default function OfficerWorkflowTimeline({ currentStatus }: OfficerWorkflowTimelineProps) {
  const { t } = useI18n();
  const isRejected = currentStatus === "Rejected";
  const currentIdx = LIFECYCLE_STAGES.indexOf(currentStatus);

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-subtle pb-3">
        <div>
          <h3 className="text-base font-semibold text-fg">{t("officerOps.workflowTitle")}</h3>
          <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.workflowSubtitle")}</p>
        </div>
        {isRejected && (
          <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-danger-text ring-1 ring-danger-ring">
            <X className="h-3 w-3" aria-hidden="true" />
            {t("officerOps.wfRejected")}
          </span>
        )}
      </div>

      <ol className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {LIFECYCLE_STAGES.map((stage, idx) => {
          const completed = !isRejected && currentIdx > idx;
          const active = !isRejected && currentIdx === idx;
          const blockedByReject = isRejected && idx >= 1;

          return (
            <li
              key={stage}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border p-3 xl:flex-col xl:items-start",
                completed && "border-accent-ring bg-accent-soft/60",
                active && "border-info-solid bg-info-soft ring-1 ring-info-ring",
                !completed && !active && "border-border-subtle bg-surface-elevated/40",
                blockedByReject && "opacity-60",
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs",
                  completed && "border-brand-600 bg-brand-600 text-white",
                  active && "border-info-solid bg-surface text-info-text",
                  !completed && !active && "border-border-strong bg-surface text-fg-muted",
                )}
              >
                {completed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                {active && <Clock className="h-3.5 w-3.5" aria-hidden="true" />}
                {!completed && !active && <Circle className="h-2.5 w-2.5" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[10px] text-fg-muted">0{idx + 1}</p>
                <p
                  className={cn(
                    "text-xs font-semibold leading-snug",
                    active ? "text-info-text" : completed ? "text-accent-text" : "text-fg-secondary",
                  )}
                >
                  {translateWorkflowStatus(stage, t)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
