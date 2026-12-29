"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import {
  accountNavItems as defaultAccountNav,
  navItems as defaultCitizenNav,
  UNREAD_NOTIFICATIONS_COUNT,
} from "@/data/dashboard";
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
  unreadNotifications = UNREAD_NOTIFICATIONS_COUNT,
  footerLabelKey = "common.footerCitizen",
  footerNoticeKey = "common.sidebarNoticeCitizen",
}: DashboardShellProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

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
      <Sidebar
        items={items}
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
          unreadNotifications={unreadNotifications}
          notificationsHref={notificationsHref}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
        <footer className="border-t border-border-subtle bg-surface/70 px-4 py-4 text-center text-xs text-fg-muted sm:px-6 lg:px-8">
          {t(footerLabelKey)}
        </footer>
      </div>
    </div>
  );
}
