"use client";

import Link from "next/link";
import { Bell, ChevronRight, CirclePlus, MapPinned, Phone, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { QuickAction, QuickActionKey } from "@/types/dashboard";

const ACTION_STYLES: Record<
  QuickActionKey,
  { Icon: LucideIcon; icon: string; titleKey: string; descKey: string }
> = {
  submit: {
    Icon: CirclePlus,
    icon: "bg-brand-600 text-white",
    titleKey: "dashboard.quickSubmitTitle",
    descKey: "dashboard.quickSubmitDesc",
  },
  track: {
    Icon: MapPinned,
    icon: "bg-info-soft text-info-text ring-1 ring-info-ring",
    titleKey: "dashboard.quickTrackTitle",
    descKey: "dashboard.quickTrackDesc",
  },
  notifications: {
    Icon: Bell,
    icon: "bg-warning-soft text-warning-text ring-1 ring-warning-ring",
    titleKey: "dashboard.quickNotificationsTitle",
    descKey: "dashboard.quickNotificationsDesc",
  },
};

interface QuickActionsProps {
  actions: QuickAction[];
  unreadNotifications?: number;
  latestComplaintId?: string;
}

export default function QuickActions({
  actions,
  unreadNotifications = 0,
  latestComplaintId,
}: QuickActionsProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      <section
        className="rounded-2xl border border-border-subtle bg-surface shadow-card"
        aria-labelledby="quick-actions-heading"
      >
        <div className="border-b border-border-subtle px-5 py-4">
          <h2 id="quick-actions-heading" className="text-base font-semibold text-fg">
            {t("dashboard.quickTitle")}
          </h2>
          <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">{t("dashboard.quickSubtitle")}</p>
        </div>
        <ul className="grid grid-cols-1 gap-2 p-3 md:grid-cols-3 2xl:grid-cols-1">
          {actions.map((action) => {
            const { Icon, icon, titleKey, descKey } = ACTION_STYLES[action.key];
            const href =
              action.key === "track" && latestComplaintId
                ? `/track?id=${encodeURIComponent(latestComplaintId)}`
                : action.href;
            return (
              <li key={action.key}>
                <Link
                  href={href}
                  className="group flex h-full items-center gap-3.5 rounded-xl border border-transparent p-3 transition-colors hover:border-border-subtle hover:bg-surface-elevated"
                >
                  <span
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                      icon,
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-fg">
                      <span className="truncate">{t(titleKey)}</span>
                      {action.key === "notifications" && unreadNotifications > 0 && (
                        <span className="rounded-full bg-danger-solid px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {unreadNotifications}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">
                      {t(descKey)}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <aside className="rounded-2xl border border-info-ring bg-info-soft p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-info-text ring-1 ring-info-ring">
            <Phone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-fg">{t("dashboard.helplineTitle")}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-fg-secondary">
              {t("dashboard.helplineBodyPrefix")}{" "}
              <span className="font-semibold text-info-text">1800-123-4567</span>{" "}
              {t("dashboard.helplineBodySuffix")}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
