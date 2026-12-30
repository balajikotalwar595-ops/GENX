"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import OfficerSidebar from "./OfficerSidebar";
import OfficerTopbar from "./OfficerTopbar";
import { officerNavItems } from "@/data/officer";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";
import {
  loadOfficerDismissedIds,
  loadOfficerReadIds,
  OFFICER_NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/officerNotificationStore";
import type {
  OfficerAlertItem,
  OfficerGrievanceItem,
  OfficerIncidentItem,
  OfficerNotificationItem,
} from "@/types/officer";

interface OfficerShellProps {
  pageTitle?: string;
  pageTitleKey?: string;
  pageTitleVars?: Record<string, string | number>;
  fullHeight?: boolean;
  children: ReactNode;
}

function resolveOfficerActiveKey(pathname: string): string {
  if (pathname.startsWith("/officer/grievances")) return "assignedGrievances";
  if (pathname.startsWith("/officer/incidents")) return "incidents";
  if (pathname.startsWith("/officer/assistant")) return "assistant";
  if (pathname.startsWith("/officer/hotspots")) return "hotspots";
  if (pathname.startsWith("/officer/departments")) return "departments";
  if (pathname.startsWith("/officer/sla")) return "sla";
  if (pathname.startsWith("/officer/verification")) return "verification";
  if (pathname.startsWith("/officer/audit")) return "audit";
  if (pathname.startsWith("/officer/policies")) return "policies";
  if (pathname.startsWith("/officer/notifications")) return "notifications";
  if (pathname.startsWith("/officer/settings")) return "settings";
  if (pathname.startsWith("/officer/history")) return "overview";
  if (pathname.startsWith("/officer/reports")) return "overview";
  return "overview";
}

export default function OfficerShell({
  pageTitle,
  pageTitleKey = "pages.officerDashboard",
  pageTitleVars,
  fullHeight = false,
  children,
}: OfficerShellProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [liveAlerts, setLiveAlerts] = useState<OfficerAlertItem[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<OfficerNotificationItem[]>([]);
  const [liveGrievances, setLiveGrievances] = useState<OfficerGrievanceItem[]>([]);
  const [liveIncidents, setLiveIncidents] = useState<OfficerIncidentItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  useEffect(() => {
    const syncLocal = (): void => {
      setReadIds(loadOfficerReadIds());
      setDismissedIds(loadOfficerDismissedIds());
    };
    syncLocal();
    window.addEventListener(OFFICER_NOTIFICATIONS_UPDATED_EVENT, syncLocal);
    window.addEventListener("storage", syncLocal);
    return () => {
      window.removeEventListener(OFFICER_NOTIFICATIONS_UPDATED_EVENT, syncLocal);
      window.removeEventListener("storage", syncLocal);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadOverview = async (): Promise<void> => {
      try {
        const res = await fetch("/api/officer/overview", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          grievances?: OfficerGrievanceItem[];
          incidents?: OfficerIncidentItem[];
          alerts?: OfficerAlertItem[];
          notifications?: OfficerNotificationItem[];
        };
        if (!active) return;
        setLiveGrievances(data.grievances ?? []);
        setLiveIncidents(data.incidents ?? []);
        setLiveAlerts(data.alerts ?? []);
        setLiveNotifications(data.notifications ?? []);
      } catch {
        // ignore transient network errors
      }
    };
    void loadOverview();
    return () => {
      active = false;
    };
  }, [pathname]);

  const { visibleNotifications, unreadCount } = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    const readSet = new Set(readIds);
    const visible = liveNotifications.filter((n) => !dismissedSet.has(n.id));
    const unread = visible.filter((n) => !readSet.has(n.id)).length;
    return { visibleNotifications: visible, unreadCount: unread };
  }, [liveNotifications, readIds, dismissedIds]);

  const resolvedNavItems = useMemo(
    () =>
      officerNavItems.map((item) =>
        item.key === "notifications"
          ? { ...item, badge: unreadCount > 0 ? unreadCount : undefined }
          : item,
      ),
    [unreadCount],
  );

  const activeKey = resolveOfficerActiveKey(pathname);
  const resolvedTitle = pageTitle ?? t(pageTitleKey, pageTitleVars);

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
    <div
      className={cn(
        "bg-app-bg text-fg",
        fullHeight ? "flex h-dvh flex-col overflow-hidden" : "min-h-screen",
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {t("common.skipToMain")}
      </a>
      <OfficerSidebar
        items={resolvedNavItems}
        activeKey={activeKey}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div
        className={cn(
          "flex min-w-0 flex-col lg:pl-64",
          fullHeight ? "h-dvh min-h-0 overflow-hidden" : "min-h-screen",
        )}
      >
        <OfficerTopbar
          pageTitle={resolvedTitle}
          breadcrumbCurrent={resolvedTitle}
          alerts={liveAlerts}
          notifications={visibleNotifications}
          unreadCount={unreadCount}
          grievances={liveGrievances}
          incidents={liveIncidents}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className={
            fullHeight
              ? "flex min-h-0 w-full flex-1 flex-col overflow-hidden focus:outline-none"
              : "mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
          }
        >
          {children}
        </main>
        {!fullHeight && (
          <footer className="border-t border-border-subtle bg-surface/70 px-4 py-4 text-center text-xs text-fg-muted sm:px-6 lg:px-8">
            {t("common.footerOfficer")}
          </footer>
        )}
      </div>
    </div>
  );
}
