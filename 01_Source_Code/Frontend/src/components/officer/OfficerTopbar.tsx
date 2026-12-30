"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight, Globe2, Layers, Menu, Search, UserRound, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { LOCALE_OPTIONS, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { cn, formatDate } from "@/lib/format";
import { markOfficerNotificationsRead } from "@/lib/officerNotificationStore";
import type {
  OfficerAlertItem,
  OfficerGrievanceItem,
  OfficerIncidentItem,
  OfficerNotificationItem,
} from "@/types/officer";

interface OfficerTopbarProps {
  pageTitle: string;
  breadcrumbCurrent: string;
  alerts: OfficerAlertItem[];
  notifications?: OfficerNotificationItem[];
  unreadCount?: number;
  grievances?: OfficerGrievanceItem[];
  incidents?: OfficerIncidentItem[];
  onMenuClick: () => void;
}

const ALERT_BADGE_STYLE: Record<string, string> = {
  critical: "bg-danger-solid",
  disputed: "bg-danger-solid",
  overdue: "bg-warning-solid",
  review: "bg-info-solid",
  update: "bg-brand-500",
};

/**
 * Single shared Officer Topbar owning the unified global search across
 * mock grievance IDs, titles, wards, departments, and incidents.
 */
export default function OfficerTopbar({
  pageTitle,
  breadcrumbCurrent,
  alerts,
  notifications,
  unreadCount,
  grievances = [],
  incidents = [],
  onMenuClick,
}: OfficerTopbarProps) {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { user } = useAuth();
  const userInitial = (user?.displayName || user?.email || "").trim().charAt(0).toUpperCase();
  const [query, setQuery] = useState<string>("");
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [alertsOpen, setAlertsOpen] = useState<boolean>(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);

  const trimmed = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmed) return { grievances: [], incidents: [] };
    const matchedGrievances = grievances
      .filter((g) =>
        `${g.id} ${g.title} ${g.ward} ${g.category} ${g.department}`
          .toLowerCase()
          .includes(trimmed),
      )
      .slice(0, 5);
    const matchedIncidents = incidents
      .filter((inc) =>
        `${inc.id} ${inc.title} ${inc.ward} ${inc.suggestedDepartment} ${inc.relatedGrievanceIds.join(" ")}`
          .toLowerCase()
          .includes(trimmed),
      )
      .slice(0, 3);
    return { grievances: matchedGrievances, incidents: matchedIncidents };
  }, [trimmed, grievances, incidents]);

  const hasResults =
    searchResults.grievances.length > 0 || searchResults.incidents.length > 0;

  useEffect(() => {
    if (!alertsOpen && !searchOpen) return;
    const onPointerDown = (event: MouseEvent): void => {
      if (alertsOpen && alertRef.current && !alertRef.current.contains(event.target as Node)) {
        setAlertsOpen(false);
      }
      if (
        searchOpen &&
        searchRef.current &&
        !searchRef.current.contains(event.target as Node) &&
        (!mobileSearchRef.current || !mobileSearchRef.current.contains(event.target as Node))
      ) {
        setSearchOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setAlertsOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [alertsOpen, searchOpen]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setSearchOpen(false);
    const cleaned = query.trim();
    router.push(
      cleaned ? `/officer/grievances?q=${encodeURIComponent(cleaned)}` : "/officer/grievances",
    );
  };

  const closeSearch = (): void => {
    setSearchOpen(false);
  };

  const renderSearchDropdown = () => {
    if (!searchOpen || !trimmed) return null;
    return (
      <div
        role="listbox"
        className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-elevated"
      >
        {!hasResults ? (
          <p className="px-4 py-3 text-xs text-fg-muted">{t("officerOps.searchNoResults")}</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
            {searchResults.grievances.length > 0 && (
              <div className="p-2">
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                  {t("officerOps.searchGroupGrievances")}
                </p>
                {searchResults.grievances.map((g) => (
                  <Link
                    key={g.id}
                    href={`/officer/grievances/${g.id}`}
                    onClick={closeSearch}
                    className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-surface-elevated"
                  >
                    <p className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-info-text">{g.id}</span>
                      <span className="truncate text-[10px] text-fg-muted">{g.ward}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-fg">{g.title}</p>
                  </Link>
                ))}
              </div>
            )}

            {searchResults.incidents.length > 0 && (
              <div className="p-2">
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                  {t("officerOps.searchGroupIncidents")}
                </p>
                {searchResults.incidents.map((inc) => (
                  <Link
                    key={inc.id}
                    href={`/officer/incidents/${inc.id}`}
                    onClick={closeSearch}
                    className="flex items-start gap-2 rounded-lg px-2.5 py-2 transition-colors hover:bg-surface-elevated"
                  >
                    <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-solid" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-warning-text">{inc.id}</p>
                      <p className="truncate text-xs font-medium text-fg">{inc.title}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                router.push(`/officer/grievances?q=${encodeURIComponent(query.trim())}`);
              }}
              className="block w-full bg-surface-elevated/60 px-4 py-2.5 text-left text-xs font-semibold text-info-text hover:bg-surface-elevated"
            >
              {t("officerOps.searchViewAllGrievances", { query: query.trim() })}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-border-subtle bg-surface/92 backdrop-blur supports-[backdrop-filter]:bg-surface/82">
      <div className="flex h-16 items-center gap-2.5 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuClick}
          className="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-secondary hover:bg-surface-elevated hover:text-fg lg:hidden"
          aria-label={t("common.openNavigation")}
          aria-controls="officer-sidebar"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <nav
            aria-label="Breadcrumb"
            className="hidden items-center gap-1 text-[11px] text-fg-muted sm:flex"
          >
            <Link href="/officer" className="hover:text-info-text">
              {t("officerOps.breadcrumbRoot")}
            </Link>
            <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate font-medium text-fg-secondary">{breadcrumbCurrent}</span>
          </nav>
          <h1 className="truncate text-base font-semibold leading-tight text-fg sm:text-[17px]">
            {pageTitle}
          </h1>
        </div>

        {/* Single shared global search (desktop / laptop) */}
        <div ref={searchRef} className="relative hidden w-64 lg:block xl:w-80">
          <form onSubmit={handleSearchSubmit} role="search">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder={t("officerOps.searchGlobalPlaceholder")}
              aria-label={t("officerOps.searchGlobalPlaceholder")}
              className="h-9 w-full rounded-lg border border-border-subtle bg-surface-elevated pl-9 pr-8 text-xs text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(false);
                }}
                aria-label={t("common.clearSearch")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-fg-muted hover:text-fg"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>
          {renderSearchDropdown()}
        </div>

        {/* Language selector */}
        <div className="relative hidden shrink-0 items-center sm:flex">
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

        {/* Operational alerts / notifications */}
        <div className="relative shrink-0" ref={alertRef}>
          {(() => {
            const displayItems =
              notifications !== undefined
                ? notifications.slice(0, 6)
                : alerts.slice(0, 6);
            const badgeCount =
              unreadCount !== undefined ? unreadCount : displayItems.length;

            return (
              <>
                <button
                  type="button"
                  onClick={() => setAlertsOpen((v) => !v)}
                  aria-expanded={alertsOpen}
                  aria-haspopup="menu"
                  aria-label={t("officerOps.alertsButtonAria", { count: badgeCount })}
                  className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface text-fg-secondary transition-colors hover:border-border-strong hover:bg-surface-elevated hover:text-fg"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {badgeCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-solid px-1 text-[10px] font-semibold text-white ring-2 ring-surface">
                      {badgeCount}
                    </span>
                  )}
                </button>

                {alertsOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-elevated"
                  >
                    <div className="border-b border-border-subtle px-4 py-3">
                      <p className="text-sm font-semibold text-fg">{t("officerOps.alertsTitle")}</p>
                      <p className="text-[11px] text-fg-muted">{t("officerOps.alertsSubtitle")}</p>
                    </div>
                    {displayItems.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-fg-muted">
                        {t("officerOps.noAlertsEmpty")}
                      </p>
                    ) : (
                      <ul className="max-h-72 divide-y divide-border-subtle overflow-y-auto">
                        {displayItems.map((alert) => (
                          <li key={alert.id}>
                            <Link
                              href={`/officer/grievances/${alert.grievanceId}`}
                              onClick={() => {
                                markOfficerNotificationsRead([alert.id]);
                                setAlertsOpen(false);
                              }}
                              className="flex items-start gap-2.5 px-4 py-3 transition-colors hover:bg-surface-elevated"
                            >
                              <span
                                className={cn(
                                  "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                  ALERT_BADGE_STYLE[alert.kind] ?? "bg-info-solid",
                                )}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-fg">{alert.title}</p>
                                <p className="mt-0.5 text-[11px] text-fg-muted">
                                  <span className="font-mono text-info-text">
                                    {alert.grievanceId}
                                  </span>{" "}
                                  · {formatDate(alert.date, locale)}
                                </p>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="border-t border-border-subtle bg-surface-elevated/50 px-4 py-2.5">
                      <Link
                        href="/officer/notifications"
                        onClick={() => setAlertsOpen(false)}
                        className="block text-center text-xs font-semibold text-info-text hover:underline"
                      >
                        {t("officerOps.viewAllNotifications")} →
                      </Link>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>

        <ThemeToggle />

        <Link
          href="/login?from=officer"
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

      {/* Compact mobile search bar (same single global search state) */}
      <div className="border-t border-border-subtle px-4 py-2.5 lg:hidden">
        <div ref={mobileSearchRef} className="relative">
          <form onSubmit={handleSearchSubmit} role="search">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder={t("officerOps.searchGlobalPlaceholder")}
              aria-label={t("officerOps.searchGlobalPlaceholder")}
              className="h-9 w-full rounded-lg border border-border-subtle bg-surface-elevated pl-9 pr-8 text-sm text-fg placeholder:text-fg-muted focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(false);
                }}
                aria-label={t("common.clearSearch")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-fg-muted hover:text-fg"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>
          {renderSearchDropdown()}
        </div>
      </div>
    </header>
  );
}
