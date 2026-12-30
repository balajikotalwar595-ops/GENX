"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { translateWorkflowStatus, workflowStatusStyle } from "./officerLabels";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PriorityBadge from "@/components/ui/PriorityBadge";
import { useI18n } from "@/i18n/provider";
import { cn, formatDate } from "@/lib/format";
import {
  dismissAllOfficerNotifications,
  dismissOfficerNotification,
  loadOfficerDismissedIds,
  loadOfficerReadIds,
  markOfficerNotificationsRead,
  OFFICER_NOTIFICATIONS_UPDATED_EVENT,
  restoreDismissedOfficerNotifications,
} from "@/lib/officerNotificationStore";
import type { OfficerNotificationItem, OfficerNotificationKind } from "@/types/officer";

type FilterTab = "all" | "urgent" | "review" | "update";

const KIND_STYLE: Record<
  OfficerNotificationKind,
  { Icon: LucideIcon; box: string; labelKey: string }
> = {
  critical: {
    Icon: AlertTriangle,
    box: "bg-danger-soft text-danger-text ring-danger-ring",
    labelKey: "officerNotif.kindCritical",
  },
  overdue: {
    Icon: Clock,
    box: "bg-warning-soft text-warning-text ring-warning-ring",
    labelKey: "officerNotif.kindOverdue",
  },
  review: {
    Icon: Bell,
    box: "bg-info-soft text-info-text ring-info-ring",
    labelKey: "officerNotif.kindReview",
  },
  update: {
    Icon: CheckCircle2,
    box: "bg-accent-soft text-accent-text ring-accent-ring",
    labelKey: "officerNotif.kindUpdate",
  },
};

interface OfficerNotificationsViewProps {
  initialNotifications: OfficerNotificationItem[];
}

export default function OfficerNotificationsView({
  initialNotifications,
}: OfficerNotificationsViewProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [notifications, setNotifications] =
    useState<OfficerNotificationItem[]>(initialNotifications);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [newlySeenIds, setNewlySeenIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<FilterTab>("all");
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const capturedInitialNewRef = useRef<boolean>(false);

  useEffect(() => {
    setNotifications(initialNotifications);
  }, [initialNotifications]);

  // Sync dismissed/read state & automatically mark currently visible notifications as read
  // so the Topbar & Sidebar unread badges clear immediately once the Officer views this page.
  useEffect(() => {
    const syncState = (): void => {
      const dismissed = loadOfficerDismissedIds();
      setDismissedIds(dismissed);
      const dismissedSet = new Set(dismissed);
      const visibleIds = notifications
        .filter((n) => !dismissedSet.has(n.id))
        .map((n) => n.id);

      if (!capturedInitialNewRef.current && visibleIds.length > 0) {
        const readSet = new Set(loadOfficerReadIds());
        const fresh = new Set(visibleIds.filter((id) => !readSet.has(id)));
        setNewlySeenIds(fresh);
        capturedInitialNewRef.current = true;
      }

      if (visibleIds.length > 0) {
        markOfficerNotificationsRead(visibleIds);
      }
    };

    syncState();
    window.addEventListener(OFFICER_NOTIFICATIONS_UPDATED_EVENT, syncState);
    window.addEventListener("storage", syncState);
    return () => {
      window.removeEventListener(OFFICER_NOTIFICATIONS_UPDATED_EVENT, syncState);
      window.removeEventListener("storage", syncState);
    };
  }, [notifications]);

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const activeItems = useMemo(
    () => notifications.filter((item) => !dismissedSet.has(item.id)),
    [notifications, dismissedSet],
  );

  const dismissedCount = notifications.length - activeItems.length;

  const counts = useMemo(
    () => ({
      all: activeItems.length,
      urgent: activeItems.filter((i) => i.kind === "critical" || i.kind === "overdue").length,
      review: activeItems.filter((i) => i.kind === "review").length,
      update: activeItems.filter((i) => i.kind === "update").length,
    }),
    [activeItems],
  );

  const visibleItems = useMemo(() => {
    if (filter === "urgent") {
      return activeItems.filter((i) => i.kind === "critical" || i.kind === "overdue");
    }
    if (filter === "review") {
      return activeItems.filter((i) => i.kind === "review");
    }
    if (filter === "update") {
      return activeItems.filter((i) => i.kind === "update");
    }
    return activeItems;
  }, [activeItems, filter]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/officer/overview", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { notifications?: OfficerNotificationItem[] };
        if (Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      }
      router.refresh();
    } catch {
      // ignore transient network error
    } finally {
      setRefreshing(false);
    }
  }, [router]);

  const handleDismiss = (id: string): void => {
    setDismissedIds(dismissOfficerNotification(id));
  };

  const handleClearAll = (): void => {
    setDismissedIds(dismissAllOfficerNotifications(activeItems.map((i) => i.id)));
  };

  const handleRestoreDismissed = (): void => {
    setDismissedIds(restoreDismissedOfficerNotifications());
  };

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: "all", label: t("officerNotif.tabAll"), count: counts.all },
    { key: "urgent", label: t("officerNotif.tabUrgent"), count: counts.urgent },
    { key: "review", label: t("officerNotif.tabReview"), count: counts.review },
    { key: "update", label: t("officerNotif.tabUpdate"), count: counts.update },
  ];

  return (
    <div className="space-y-5">
      {/* Filter tabs + toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label={t("officerNotif.filterAria")}
        >
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                  active
                    ? "bg-accent-soft text-accent-text"
                    : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[11px] font-semibold",
                    active ? "bg-brand-600 text-white" : "bg-surface-elevated text-fg-muted",
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 text-xs font-medium text-fg-secondary transition-colors hover:border-border-strong hover:bg-surface-elevated hover:text-fg disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            {t("officerNotif.refreshBtn")}
          </button>

          {dismissedCount > 0 && (
            <button
              type="button"
              onClick={handleRestoreDismissed}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 text-xs font-medium text-info-text transition-colors hover:border-border-strong hover:bg-surface-elevated"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t("officerNotif.restoreBtn", { count: dismissedCount })}
            </button>
          )}

          {activeItems.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 text-xs font-medium text-danger-text transition-colors hover:border-danger-ring hover:bg-danger-soft"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("officerNotif.clearAllBtn")}
            </button>
          )}
        </div>
      </div>

      {/* List or empty state */}
      {visibleItems.length === 0 ? (
        <EmptyState
          title={t("officerNotif.emptyTitle")}
          description={
            filter !== "all" && activeItems.length > 0
              ? t("officerNotif.emptyFilteredDesc")
              : dismissedCount > 0
                ? t("officerNotif.emptyDismissedDesc")
                : t("officerNotif.emptyDefaultDesc")
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {filter !== "all" && activeItems.length > 0 && (
                <Button type="button" variant="secondary" onClick={() => setFilter("all")}>
                  {t("officerNotif.showAllBtn", { count: activeItems.length })}
                </Button>
              )}
              {dismissedCount > 0 && (
                <Button type="button" variant="secondary" onClick={handleRestoreDismissed}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t("officerNotif.restoreDismissedBtn", { count: dismissedCount })}
                </Button>
              )}
              <Button href="/officer/grievances" variant="primary">
                {t("officerNotif.openQueueBtn")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          {visibleItems.map((item) => {
            const meta = KIND_STYLE[item.kind];
            const Icon = meta.Icon;
            const isFresh = newlySeenIds.has(item.id);
            return (
              <li
                key={item.id}
                className={cn(
                  "flex flex-col gap-3.5 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between sm:p-5",
                  isFresh && "bg-info-soft/35",
                )}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1",
                      meta.box,
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-fg">{item.title}</p>
                      {isFresh && (
                        <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {t("officerNotif.newBadge")}
                        </span>
                      )}
                      <PriorityBadge priority={item.priority} />
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                          workflowStatusStyle(item.workflowStatus),
                        )}
                      >
                        {translateWorkflowStatus(item.workflowStatus, t)}
                      </span>
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-fg-secondary sm:text-sm">
                      {item.message}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
                      <Link
                        href={item.href}
                        className="font-mono font-semibold text-info-text hover:underline"
                      >
                        {item.grievanceId}
                      </Link>
                      <span>{t(meta.labelKey)}</span>
                      <span>{item.ward}</span>
                      <span className="hidden sm:inline">{item.department}</span>
                      <time dateTime={item.date}>{formatDate(item.date, locale)}</time>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                  <Button href={item.href} variant="secondary" size="sm">
                    {t("common.openCase")}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDismiss(item.id)}
                    aria-label={t("officerNotif.dismissAria", { id: item.grievanceId })}
                    title={t("officerNotif.dismissTitle")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface text-fg-muted transition-colors hover:border-danger-ring hover:bg-danger-soft hover:text-danger-text"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
