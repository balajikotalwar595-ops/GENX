"use client";

import Link from "next/link";
import {
  ArrowLeftRight,
  Bell,
  Building2,
  ClipboardList,
  FilePlus2,
  FileText,
  LayoutDashboard,
  MapPinned,
  Settings,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { NavItem } from "@/types/dashboard";

const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  complaints: FileText,
  submit: FilePlus2,
  track: MapPinned,
  notifications: Bell,
  settings: Settings,
  profile: UserRound,
  officerDashboard: Building2,
  assignedGrievances: ClipboardList,
  citizenPortal: ArrowLeftRight,
};

const NAV_LABEL_KEYS: Record<string, string> = {
  dashboard: "nav.dashboard",
  complaints: "nav.complaints",
  submit: "nav.submit",
  track: "nav.track",
  notifications: "nav.notifications",
  settings: "nav.settings",
  profile: "nav.profile",
  officerDashboard: "nav.officerDashboard",
  assignedGrievances: "nav.assignedGrievances",
  citizenPortal: "nav.citizenPortal",
};

interface SidebarProps {
  items: NavItem[];
  accountItems?: NavItem[];
  activeKey: string;
  open: boolean;
  onClose: () => void;
  portalSubtitleKey?: string;
  footerNoticeKey?: string;
}

export default function Sidebar({
  items,
  accountItems = [],
  activeKey,
  open,
  onClose,
  portalSubtitleKey = "brand.citizenSubtitle",
  footerNoticeKey = "common.sidebarNoticeCitizen",
}: SidebarProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const userInitial = (user?.displayName || user?.email || "").trim().charAt(0).toUpperCase();

  const renderNavItem = (item: NavItem) => {
    const Icon = NAV_ICONS[item.key] ?? FileText;
    const active = item.key === activeKey;
    const labelKey = NAV_LABEL_KEYS[item.key];
    const label = labelKey ? t(labelKey) : item.label;

    return (
      <li key={item.key}>
        <Link
          href={item.href}
          onClick={onClose}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
            active
              ? "bg-accent-soft text-accent-text"
              : "text-fg-secondary hover:bg-surface-elevated hover:text-fg",
          )}
        >
          {active && (
            <span
              className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-600 dark:bg-brand-400"
              aria-hidden="true"
            />
          )}
          <Icon
            className={cn(
              "h-5 w-5 shrink-0",
              active ? "text-accent-text" : "text-fg-muted group-hover:text-fg",
            )}
            aria-hidden="true"
          />
          <span className="flex-1 truncate">{label}</span>
          {item.badge !== undefined && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                active ? "bg-brand-600 text-white" : "bg-surface-subtle text-fg-secondary",
              )}
            >
              {item.badge}
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      {/* Mobile / tablet backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        id="dashboard-sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border-subtle bg-surface transition-transform duration-200 ease-out lg:w-64 lg:translate-x-0",
          open ? "translate-x-0 shadow-elevated" : "-translate-x-full",
        )}
        aria-label={t("common.navigation")}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border-subtle px-5">
          <Link href={items[0]?.href ?? "/"} onClick={onClose} className="min-w-0 rounded-lg">
            <BrandLogo subtitleKey={portalSubtitleKey} />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-fg-muted hover:bg-surface-elevated hover:text-fg lg:hidden"
            aria-label={t("common.closeNavigation")}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto px-3 py-5">
          <nav aria-label={t("common.navigation")}>
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              {t("common.navigation")}
            </p>
            <ul className="space-y-1">{items.map(renderNavItem)}</ul>
          </nav>

          <div className="mb-4 mt-5 px-0.5">
            <div className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-surface-elevated/70 p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
              <p className="text-[11px] leading-relaxed text-fg-secondary">{t(footerNoticeKey)}</p>
            </div>
          </div>

          {accountItems.length > 0 && (
            <nav
              aria-label={t("nav.account")}
              className="mt-auto border-t border-border-subtle pt-4"
            >
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                {t("nav.account")}
              </p>

              <Link
                href="/login?from=citizen"
                onClick={onClose}
                className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-elevated"
                aria-label={user ? user.displayName || user.email || "Account" : "Login"}
                title={user ? user.displayName || user.email || "Account" : "Login"}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-subtle bg-surface text-fg-secondary">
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
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-fg">
                    {user ? user.displayName || "Account" : "Login / Sign Up"}
                  </p>
                  <p className="truncate text-[11px] text-fg-muted">
                    {user?.email ?? "Sign in to NEXTCIV"}
                  </p>
                </div>
              </Link>
            </nav>
          )}
        </div>
      </aside>
    </>
  );
}
