"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Layers,
  MessageSquare,
  RefreshCw,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { translateAuditEventType } from "./officerLabels";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import { SelectFilter } from "@/components/ui/SearchAndFilters";
import { MOCK_REFERENCE_DATE_ISO } from "@/data/officer";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { AuditEventType, AuditTimelineRecord } from "@/types/officer";

const EVENT_META: Record<AuditEventType, { Icon: LucideIcon; style: string }> = {
  CREATION: {
    Icon: FilePlus2,
    style: "bg-accent-soft text-accent-text ring-accent-ring",
  },
  ASSIGNMENT: {
    Icon: UserCheck,
    style: "bg-info-soft text-info-text ring-info-ring",
  },
  OFFICER_REVIEW: {
    Icon: ClipboardCheck,
    style: "bg-warning-soft text-warning-text ring-warning-ring",
  },
  STATUS_CHANGE: {
    Icon: RefreshCw,
    style: "bg-info-soft text-info-text ring-info-ring",
  },
  INCIDENT_SUGGESTION: {
    Icon: Layers,
    style: "bg-warning-soft text-warning-text ring-warning-ring",
  },
  RESOLUTION_SUBMITTED: {
    Icon: CheckCircle2,
    style: "bg-accent-soft text-accent-text ring-accent-ring",
  },
  CITIZEN_FEEDBACK: {
    Icon: MessageSquare,
    style: "bg-danger-soft text-danger-text ring-danger-ring",
  },
  REVIEW_OUTCOME: {
    Icon: Activity,
    style: "bg-accent-soft text-accent-text ring-accent-ring",
  },
};

const REF_MS = Date.parse(`${MOCK_REFERENCE_DATE_ISO}T23:59:59Z`);

interface AuditTimelineViewProps {
  events: AuditTimelineRecord[];
}

export default function AuditTimelineView({ events }: AuditTimelineViewProps) {
  const { t, locale } = useI18n();
  const [eventType, setEventType] = useState<string>("all");
  const [days, setDays] = useState<string>("all");

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (eventType !== "all" && e.eventType !== eventType) return false;
      if (days !== "all") {
        const ageDays = (REF_MS - Date.parse(e.timestampIso)) / 86400_000;
        if (ageDays > Number(days)) return false;
      }
      return true;
    });
  }, [events, eventType, days]);

  const typeOptions = [
    { value: "all", label: t("officerOps.auditAllTypes") },
    { value: "CREATION", label: t("officerOps.auditTypeCreation") },
    { value: "ASSIGNMENT", label: t("officerOps.auditTypeAssignment") },
    { value: "OFFICER_REVIEW", label: t("officerOps.auditTypeOfficerReview") },
    { value: "STATUS_CHANGE", label: t("officerOps.auditTypeStatusChange") },
    { value: "INCIDENT_SUGGESTION", label: t("officerOps.auditTypeIncidentSuggestion") },
    { value: "RESOLUTION_SUBMITTED", label: t("officerOps.auditTypeResolutionSubmitted") },
    { value: "CITIZEN_FEEDBACK", label: t("officerOps.auditTypeCitizenFeedback") },
    { value: "REVIEW_OUTCOME", label: t("officerOps.auditTypeReviewOutcome") },
  ];

  const timeOptions = [
    { value: "all", label: t("officerOps.timeAll") },
    { value: "7", label: t("officerOps.time7") },
    { value: "14", label: t("officerOps.time14") },
    { value: "30", label: t("officerOps.time30") },
  ];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectFilter
            id="audit-type-filter"
            label={t("officerOps.auditAllTypes")}
            value={eventType}
            onChange={setEventType}
            options={typeOptions}
          />
          <SelectFilter
            id="audit-time-filter"
            label={t("officerOps.timeFilterAria")}
            value={days}
            onChange={setDays}
            options={timeOptions}
          />
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("officerOps.auditEmptyTitle")}
          description={t("officerOps.auditEmptyDesc")}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setEventType("all");
                setDays("all");
              }}
            >
              {t("common.resetFilters")}
            </Button>
          }
        />
      ) : (
        <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
          <ol className="relative space-y-5">
            {filtered.map((event, idx) => {
              const { Icon, style } = EVENT_META[event.eventType];
              const isLast = idx === filtered.length - 1;
              const datePart = event.timestampIso.slice(0, 10);
              const timePart = event.timestampIso.slice(11, 16);

              return (
                <li key={event.id} className="relative flex gap-4">
                  {!isLast && (
                    <span
                      className="absolute left-[17px] top-9 h-[calc(100%-0.5rem)] w-px bg-border-subtle"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1",
                      style,
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-xl border border-border-subtle bg-surface-elevated/45 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-semibold text-fg-secondary ring-1 ring-border-subtle">
                          {translateAuditEventType(event.eventType, t)}
                        </span>
                        <span className="font-mono text-[11px] text-fg-muted">{event.id}</span>
                      </div>
                      <time dateTime={event.timestampIso} className="text-xs text-fg-muted">
                        {formatDate(datePart, locale)} · {timePart} UTC
                      </time>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-fg">{event.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{event.summary}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-muted">
                      <span>
                        {t("officerOps.auditActorLabel")}{" "}
                        <strong className="font-medium text-fg-secondary">{event.actorLabel}</strong>
                      </span>
                      {event.grievanceId && (
                        <Link
                          href={`/officer/grievances/${event.grievanceId}`}
                          className="font-mono font-semibold text-info-text hover:underline"
                        >
                          {event.grievanceId}
                        </Link>
                      )}
                      {event.incidentId && (
                        <Link
                          href={`/officer/incidents/${event.incidentId}`}
                          className="font-mono font-semibold text-warning-text hover:underline"
                        >
                          {event.incidentId}
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
