"use client";

import Link from "next/link";
import {
  Activity,
  BarChart3,
  Bell,
  ClipboardList,
  Clock,
  History,
  Layers,
  LayoutDashboard,
  MapPinned,
  Settings,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import BrandLogo from "@/components/dashboard/BrandLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import type { NavItem } from "@/types/dashboard";

const OFFICER_ICONS: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  assignedGrievances: ClipboardList,
  incidents: Layers,
  hotspots: MapPinned,
  departments: BarChart3,
  sla: Clock,
  verification: ShieldCheck,
  audit: Activity,
  notifications: Bell,
  history: History,
  reports: BarChart3,
  settings: Settings,
};

const OFFICER_LABEL_KEYS: Record<string, string> = {
  overview: "nav.overview",
  assignedGrievances: "nav.assignedGrievances",
  incidents: "nav.incidents",
  hotspots: "nav.hotspots",
  departments: "nav.departments",
  sla: "nav.sla",
  verification: "nav.verification",
  audit: "nav.audit",
  notifications: "nav.notifications",
  history: "nav.history",
  reports: "nav.reports",
  settings: "nav.settings",
};

interface OfficerSidebarProps {
  items: NavItem[];
  activeKey: string;
  open: boolean;
  onClose: () => void;
}

export default function OfficerSidebar({ items, activeKey, open, onClose }: OfficerSidebarProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const userInitial = (user?.displayName || user?.email || "").trim().charAt(0).toUpperCase();

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        id="officer-sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border-subtle bg-surface transition-transform duration-200 ease-out lg:w-64 lg:translate-x-0",
          open ? "translate-x-0 shadow-elevated" : "-translate-x-full",
        )}
        aria-label={t("common.navigation")}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border-subtle px-5">
          <Link href="/officer" onClick={onClose} className="min-w-0 rounded-lg">
            <BrandLogo subtitleKey="brand.officerSubtitle" />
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
            <ul className="space-y-1">
              {items.map((item) => {
                const Icon = OFFICER_ICONS[item.key] ?? ClipboardList;
                const active = item.key === activeKey;
                const label = OFFICER_LABEL_KEYS[item.key]
                  ? t(OFFICER_LABEL_KEYS[item.key])
                  : item.label;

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
                      {item.badge !== undefined && item.badge > 0 && (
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
              })}
            </ul>
          </nav>

          {/* Bottom Officer profile / login circle */}
          <div className="mt-auto border-t border-border-subtle pt-4">
            <div className="rounded-xl border border-border-subtle bg-surface-elevated/70 p-3">
              <div className="flex items-center gap-2.5">
                <Link
                  href="/login"
                  onClick={onClose}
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
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-fg">
                    {user?.displayName || t("officerOps.officerProfileHeading")}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-fg-secondary">
                    {user?.email || t("officerOps.officerProfileDept")}
                  </p>
                </div>
              </div>
              <p className="mt-2 border-t border-border-subtle pt-2 text-[10px] leading-relaxed text-fg-muted">
                {t("officerOps.officerProfileNote")}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
