"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Info, Layers, ShieldCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { cn, formatDate } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { NotificationItem } from "@/types/dashboard";

const CATEGORY_STYLE = {
  Status: { Icon: Bell, style: "bg-warning-soft text-warning-text ring-warning-ring" },
  Incident: { Icon: Layers, style: "bg-info-soft text-info-text ring-info-ring" },
  Verification: { Icon: ShieldCheck, style: "bg-accent-soft text-accent-text ring-accent-ring" },
  System: { Icon: Info, style: "bg-surface-elevated text-fg-secondary ring-border-subtle" },
} as const;

interface NotificationsClientProps {
  initialItems: NotificationItem[];
}

export default function NotificationsClient({ initialItems }: NotificationsClientProps) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<NotificationItem[]>(initialItems);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const unreadCount = items.filter((item) => !item.read).length;
  const visible = filter === "unread" ? items.filter((item) => !item.read) : items;

  const markRead = (id: string): void => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
  };

  const markAllRead = (): void => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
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

        <Button
          variant="secondary"
          size="sm"
          disabled={unreadCount === 0}
          onClick={markAllRead}
        >
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          {t("notifications.markAllRead")}
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={t("notifications.emptyTitle")}
          description={t("notifications.emptyDesc")}
          action={
            <Button variant="secondary" onClick={() => setFilter("all")}>
              {t("notifications.showAll")}
            </Button>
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
                          className="font-medium text-info-text hover:underline"
                        >
                          {t("notifications.openRelated")}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {!item.read && (
                  <button
                    type="button"
                    onClick={() => markRead(item.id)}
                    className="w-fit shrink-0 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-elevated hover:text-fg"
                  >
                    {t("notifications.markRead")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
