"use client";

import Link from "next/link";
import { Bell, Globe2, Menu, UserRound } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { LOCALE_OPTIONS, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";

interface TopbarProps {
  pageTitle: string;
  unreadNotifications?: number;
  notificationsHref?: string;
  onMenuClick: () => void;
}

export default function Topbar({
  pageTitle,
  unreadNotifications = 0,
  notificationsHref,
  onMenuClick,
}: TopbarProps) {
  const { locale, setLocale, t } = useI18n();
  const { user } = useAuth();
  const userInitial = (user?.displayName || user?.email || "").trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/90 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuClick}
          className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-secondary hover:bg-surface-elevated hover:text-fg lg:hidden"
          aria-label={t("common.openNavigation")}
          aria-controls="dashboard-sidebar"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-fg sm:text-lg">
          {pageTitle}
        </h1>

        <div className="flex shrink-0 items-center gap-2">
          {/* Language selector */}
          <div className="relative flex shrink-0 items-center">
            <Globe2
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-info-text"
              aria-hidden="true"
            />
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label={t("officerOps.languageAria")}
              className="h-10 rounded-lg border border-border-subtle bg-surface pl-8 pr-2.5 text-xs font-medium text-fg transition-colors hover:border-border-strong focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} lang={opt.code}>
                  {opt.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <ThemeToggle />

          {notificationsHref && (
            <Link
              href={notificationsHref}
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface text-fg-secondary transition-colors hover:border-border-strong hover:bg-surface-elevated hover:text-fg"
              aria-label={t("notifications.ariaLabel", { count: unreadNotifications })}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-solid px-1 text-[10px] font-semibold text-white ring-2 ring-surface">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          )}

          <Link
            href="/login?from=citizen"
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-subtle bg-surface text-fg-secondary transition-colors hover:border-border-strong hover:bg-surface-elevated hover:text-fg"
            aria-label={user ? user.displayName || user.email || "Account" : "Login"}
            title={user ? user.displayName || user.email || "Account" : "Login"}
          >
            {user?.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.photoURL}
                alt={user.displayName ?? "Account"}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : userInitial ? (
              <span className="flex h-full w-full items-center justify-center bg-brand-600 text-xs font-semibold text-white">
                {userInitial}
              </span>
            ) : (
              <UserRound className="h-4 w-4" aria-hidden="true" />
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
