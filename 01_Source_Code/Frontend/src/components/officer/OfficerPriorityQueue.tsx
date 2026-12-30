"use client";

import Link from "next/link";
import { AlertCircle, AlertTriangle, ArrowRight, Clock, ShieldAlert } from "lucide-react";
import PriorityBadge from "@/components/ui/PriorityBadge";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { OfficerGrievanceItem } from "@/types/officer";

interface AttentionEntry {
  key: string;
  grievance: OfficerGrievanceItem;
  tag: string;
  tagClass: string;
  Icon: typeof AlertCircle;
}

interface OfficerPriorityQueueProps {
  grievances: OfficerGrievanceItem[];
}

export default function OfficerPriorityQueue({ grievances }: OfficerPriorityQueueProps) {
  const { t, locale } = useI18n();

  const entries: AttentionEntry[] = [];

  for (const g of grievances) {
    if (g.priority === "Critical" && g.workflowStatus !== "Resolved" && g.workflowStatus !== "Rejected") {
      entries.push({
        key: `${g.id}-critical`,
        grievance: g,
        tag: t("officerOps.attentionCritical"),
        tagClass: "bg-danger-soft text-danger-text ring-danger-ring",
        Icon: AlertCircle,
      });
    } else if (g.verificationOutcome === "Disputed by citizen") {
      entries.push({
        key: `${g.id}-disputed`,
        grievance: g,
        tag: t("officerOps.attentionDisputed"),
        tagClass: "bg-danger-soft text-danger-text ring-danger-ring",
        Icon: ShieldAlert,
      });
    } else if (g.isOverdue && g.workflowStatus !== "Resolved" && g.workflowStatus !== "Rejected") {
      entries.push({
        key: `${g.id}-overdue`,
        grievance: g,
        tag: t("officerOps.attentionOverdue"),
        tagClass: "bg-warning-soft text-warning-text ring-warning-ring",
        Icon: AlertTriangle,
      });
    } else if (g.workflowStatus === "Submitted" || g.workflowStatus === "Under Review") {
      entries.push({
        key: `${g.id}-review`,
        grievance: g,
        tag: t("officerOps.attentionReview"),
        tagClass: "bg-info-soft text-info-text ring-info-ring",
        Icon: Clock,
      });
    }
  }

  return (
    <section
      className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card"
      aria-labelledby="priority-attention-heading"
    >
      <div className="border-b border-border-subtle px-5 py-4">
        <h2 id="priority-attention-heading" className="text-base font-semibold text-fg">
          {t("officerOps.attentionTitle")}
        </h2>
        <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.attentionSubtitle")}</p>
      </div>

      {entries.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-fg-muted">
          {t("officerOps.attentionEmpty")}
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {entries.slice(0, 6).map(({ key, grievance, tag, tagClass, Icon }) => (
            <li key={key}>
              <Link
                href={`/officer/grievances/${grievance.id}`}
                className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-surface-elevated/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-info-text">
                      {grievance.id}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                        tagClass,
                      )}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {tag}
                    </span>
                    <PriorityBadge priority={grievance.priority} />
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-fg">{grievance.title}</p>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {grievance.ward} · {formatDate(grievance.submittedOn, locale)}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-info-text">
                  {t("officer.inspectCase")}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
