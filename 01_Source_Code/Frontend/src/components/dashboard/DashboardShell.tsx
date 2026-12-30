"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import {
  accountNavItems as defaultAccountNav,
  navItems as defaultCitizenNav,
} from "@/data/dashboard";
import {
  COMPLAINTS_UPDATED_EVENT,
  fetchComplaintsFromApi,
} from "@/lib/complaintStore";
import {
  getUnreadNotificationsCount,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/notificationStore";
import { useI18n } from "@/i18n/provider";
import type { NavItem } from "@/types/dashboard";

interface DashboardShellProps {
  children: ReactNode;
  activeKey?: string;
  pageTitle?: string;
  pageTitleKey?: string;
  pageTitleVars?: Record<string, string | number>;
  items?: NavItem[];
  accountItems?: NavItem[];
  portalSubtitleKey?: string;
  notificationsHref?: string;
  unreadNotifications?: number;
  footerLabelKey?: string;
  footerNoticeKey?: string;
}

function resolveCitizenNavKey(pathname: string): string {
  if (pathname === "/") return "dashboard";
  if (pathname.startsWith("/complaints/new")) return "submit";
  if (pathname.startsWith("/complaints")) return "complaints";
  if (pathname.startsWith("/track")) return "track";
  if (pathname.startsWith("/notifications")) return "notifications";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname.startsWith("/privacy")) return "privacy";
  if (pathname.startsWith("/profile")) return "profile";
  return "dashboard";
}

export default function DashboardShell({
  children,
  activeKey,
  pageTitle,
  pageTitleKey = "pages.citizenDashboard",
  pageTitleVars,
  items = defaultCitizenNav,
  accountItems = defaultAccountNav,
  portalSubtitleKey = "brand.citizenSubtitle",
  notificationsHref = "/notifications",
  unreadNotifications = 0,
  footerLabelKey = "common.footerCitizen",
  footerNoticeKey = "common.sidebarNoticeCitizen",
}: DashboardShellProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { user, loading: authLoading, sessionReady } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [liveComplaintsCount, setLiveComplaintsCount] = useState<number>(0);
  const [liveUnreadNotifications, setLiveUnreadNotifications] = useState<number>(0);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const syncComplaints = async (): Promise<void> => {
      const dbRows = await fetchComplaintsFromApi(user?.email ?? undefined);
      if (!active) return;
      setLiveComplaintsCount(dbRows.length);
    };
    const syncNotifications = async (): Promise<void> => {
      const localUnread = getUnreadNotificationsCount();
      if (!sessionReady || !user) {
        if (active) setLiveUnreadNotifications(localUnread);
        return;
      }
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (res.ok && active) {
          const data = (await res.json()) as { unreadCount?: number };
          setLiveUnreadNotifications((data.unreadCount ?? 0) + localUnread);
          return;
        }
      } catch {
        // fallback to local count
      }
      if (active) setLiveUnreadNotifications(localUnread);
    };
    const syncAll = (): void => {
      void syncComplaints();
      void syncNotifications();
    };
    syncAll();
    window.addEventListener(COMPLAINTS_UPDATED_EVENT, syncComplaints);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, syncNotifications);
    window.addEventListener("storage", syncAll);
    return () => {
      active = false;
      window.removeEventListener(COMPLAINTS_UPDATED_EVENT, syncComplaints);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, syncNotifications);
      window.removeEventListener("storage", syncAll);
    };
  }, [authLoading, sessionReady, user]);

  const resolvedUnreadNotifications = liveUnreadNotifications || unreadNotifications;

  const resolvedItems = useMemo(() => {
    return items.map((item) => {
      if (item.key === "complaints") {
        return {
          ...item,
          badge: liveComplaintsCount > 0 ? liveComplaintsCount : undefined,
        };
      }
      if (item.key === "notifications") {
        return {
          ...item,
          badge: liveUnreadNotifications > 0 ? liveUnreadNotifications : undefined,
        };
      }
      return item;
    });
  }, [items, liveComplaintsCount, liveUnreadNotifications]);

  const computedActiveKey = activeKey ?? resolveCitizenNavKey(pathname);
  const resolvedPageTitle = pageTitle ?? t(pageTitleKey, pageTitleVars);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen bg-app-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {t("common.skipToMain")}
      </a>
      <Sidebar
        items={resolvedItems}
        accountItems={accountItems}
        activeKey={computedActiveKey}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        portalSubtitleKey={portalSubtitleKey}
        footerNoticeKey={footerNoticeKey}
      />

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        <Topbar
          pageTitle={resolvedPageTitle}
          unreadNotifications={resolvedUnreadNotifications}
          notificationsHref={notificationsHref}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
        <footer className="border-t border-border-subtle bg-surface/70 px-4 py-4 text-center text-xs text-fg-muted sm:px-6 lg:px-8">
          <span>{t("common.footerCitizenShort")}</span>
          <span className="mx-2 opacity-50" aria-hidden="true">
            ·
          </span>
          <Link href="/privacy" className="font-medium text-fg-secondary hover:text-accent-text hover:underline">
            {t("nav.privacy")}
          </Link>
        </footer>
      </div>
    </div>
  );
}
