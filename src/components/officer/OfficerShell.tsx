"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import OfficerSidebar from "./OfficerSidebar";
import OfficerTopbar from "./OfficerTopbar";
import { officerAlerts, officerNavItems } from "@/data/officer";
import { useI18n } from "@/i18n/provider";

interface OfficerShellProps {
  pageTitle?: string;
  pageTitleKey?: string;
  pageTitleVars?: Record<string, string | number>;
  children: ReactNode;
}

function resolveOfficerActiveKey(pathname: string): string {
  if (pathname.startsWith("/officer/grievances")) return "assignedGrievances";
  if (pathname.startsWith("/officer/incidents")) return "incidents";
  if (pathname.startsWith("/officer/hotspots")) return "hotspots";
  if (pathname.startsWith("/officer/departments")) return "departments";
  if (pathname.startsWith("/officer/sla")) return "sla";
  if (pathname.startsWith("/officer/verification")) return "verification";
  if (pathname.startsWith("/officer/audit")) return "audit";
  if (pathname.startsWith("/officer/settings")) return "settings";
  if (pathname.startsWith("/officer/history")) return "overview";
  if (pathname.startsWith("/officer/reports")) return "overview";
  return "overview";
}

export default function OfficerShell({
  pageTitle,
  pageTitleKey = "pages.officerDashboard",
  pageTitleVars,
  children,
}: OfficerShellProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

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
    <div className="min-h-screen bg-app-bg text-fg">
      <OfficerSidebar
        items={officerNavItems}
        activeKey={activeKey}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        <OfficerTopbar
          pageTitle={resolvedTitle}
          breadcrumbCurrent={resolvedTitle}
          alerts={officerAlerts}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
        <footer className="border-t border-border-subtle bg-surface/70 px-4 py-4 text-center text-xs text-fg-muted sm:px-6 lg:px-8">
          {t("common.footerOfficer")}
        </footer>
      </div>
    </div>
  );
}
