"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Info, Layers, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { cn, formatDate } from "@/lib/format";
import {
  clearAllNotifications,
  deleteNotification,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/notificationStore";
import { useI18n } from "@/i18n/provider";
import type { NotificationItem } from "@/types/dashboard";

const CATEGORY_STYLE = {
  Status: { Icon: Bell, style: "bg-warning-soft text-warning-text ring-warning-ring" },
  Incident: { Icon: Layers, style: "bg-info-soft text-info-text ring-info-ring" },
  Verification: { Icon: ShieldCheck, style: "bg-accent-soft text-accent-text ring-accent-ring" },
  System: { Icon: Info, style: "bg-surface-elevated text-fg-secondary ring-border-subtle" },
} as const;

interface DbCitizenNotification {
  id: string;
  complaintId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  href: string;
}

function mapDbTypeToCategory(type: string): NotificationItem["category"] {
  if (type === "LINKED_TO_INCIDENT") return "Incident";
  if (type === "ESCALATED") return "Verification";
  return "Status";
}

export default function NotificationsClient() {
  const { t, locale } = useI18n();
  const { user, sessionReady } = useAuth();
  const [localItems, setLocalItems] = useState<NotificationItem[]>([]);
  const [dbItems, setDbItems] = useState<NotificationItem[]>([]);
  const [dbIds, setDbIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<"all" | "unread">("all");

  useEffect(() => {
    const syncLocal = (): void => {
      setLocalItems(loadNotifications());
    };
    syncLocal();
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, syncLocal);
    window.addEventListener("storage", syncLocal);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, syncLocal);
      window.removeEventListener("storage", syncLocal);
    };
  }, []);

  useEffect(() => {
    if (!sessionReady || !user) {
      setDbItems([]);
      setDbIds(new Set());
      return;
    }
    let active = true;
    const loadDb = async (): Promise<void> => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { notifications?: DbCitizenNotification[] };
        const rows = Array.isArray(data.notifications) ? data.notifications : [];
        if (!active) return;
        setDbIds(new Set(rows.map((r) => r.id)));
        setDbItems(
          rows.map((r) => ({
            id: r.id,
            title: r.title,
            message: r.message,
            category: mapDbTypeToCategory(r.type),
            date: r.createdAt.slice(0, 10),
            read: r.read,
            complaintId: r.complaintId,
            href: r.href,
          })),
        );
      } catch {
        // ignore transient network errors
      }
    };
    void loadDb();
    return () => {
      active = false;
    };
  }, [sessionReady, user]);

  const items = [
    ...dbItems,
    ...localItems.filter((l) => !dbIds.has(l.id)),
  ];

  const unreadCount = items.filter((item) => !item.read).length;
  const visible = filter === "unread" ? items.filter((item) => !item.read) : items;

  const handleMarkRead = (id: string): void => {
    if (dbIds.has(id)) {
      setDbItems((prev) => prev.map((it) => (it.id === id ? { ...it, read: true } : it)));
      void fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }).catch(
        () => {},
      );
      window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
      return;
    }
    setLocalItems(markNotificationRead(id));
  };

  const handleMarkAllRead = (): void => {
    const unreadDb = dbItems.filter((it) => !it.read);
    if (unreadDb.length > 0) {
      setDbItems((prev) => prev.map((it) => ({ ...it, read: true })));
      for (const it of unreadDb) {
        void fetch(`/api/notifications/${encodeURIComponent(it.id)}/read`, {
          method: "PATCH",
        }).catch(() => {});
      }
      window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
    }
    setLocalItems(markAllNotificationsRead());
  };

  const handleDelete = (id: string): void => {
    if (dbIds.has(id)) {
      handleMarkRead(id);
      return;
    }
    setLocalItems(deleteNotification(id));
  };

  const handleClearAll = (): void => {
    handleMarkAllRead();
    setLocalItems(clearAllNotifications());
  };

  const categoryLabel = (cat: NotificationItem["category"]): string => {
    if (cat === "Status") return t("notifications.categoryStatus");
    if (cat === "Incident") return t("notifications.categoryIncident");
    if (cat === "Verification") return t("notifications.categoryVerification");
    return t("notifications.categorySystem");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card">
        <div className="flex items-center gap-2" role="tablist" aria-label={t("notifications.title")}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            onClick={() => setFilter("all")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              filter === "all"
                ? "bg-accent-soft text-accent-text"
                : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
            )}
          >
            {t("notifications.tabAll", { count: items.length })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "unread"}
            onClick={() => setFilter("unread")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              filter === "unread"
                ? "bg-accent-soft text-accent-text"
                : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
            )}
          >
            {t("notifications.tabUnread", { count: unreadCount })}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            {t("notifications.markAllRead")}
          </Button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 text-xs font-medium text-danger-text transition-colors hover:border-danger-ring hover:bg-danger-soft"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={t("notifications.emptyTitle")}
          description={t("notifications.emptyDesc")}
          action={
            filter === "unread" && items.length > 0 ? (
              <Button type="button" variant="secondary" onClick={() => setFilter("all")}>
                {t("notifications.showAll")}
              </Button>
            ) : (
              <Button href="/complaints/new" variant="primary">
                Submit a Complaint
              </Button>
            )
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
          {visible.map((item) => {
            const { Icon, style } = CATEGORY_STYLE[item.category];
            return (
              <li
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between sm:p-5",
                  !item.read && "bg-info-soft/45",
                )}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1",
                      style,
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-fg">{item.title}</p>
                      {!item.read && (
                        <span
                          className="h-2 w-2 rounded-full bg-info-solid"
                          aria-label={t("notifications.unreadAria")}
                        />
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-fg-secondary sm:text-sm">
                      {item.message}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-fg-muted">
                      <span>{categoryLabel(item.category)}</span>
                      <time dateTime={item.date}>{formatDate(item.date, locale)}</time>
                      {item.href && (
                        <Link
                          href={item.href}
                          onClick={() => {
                            if (!item.read) handleMarkRead(item.id);
                          }}
                          className="font-medium text-info-text hover:underline"
                        >
                          {t("notifications.openRelated")}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(item.id)}
                      className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-elevated hover:text-fg"
                    >
                      {t("notifications.markRead")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Delete notification"
                    title="Delete notification"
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
