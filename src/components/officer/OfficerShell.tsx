"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { officerNavItems } from "@/data/officer";

interface OfficerShellProps {
  pageTitle?: string;
  pageTitleKey?: string;
  pageTitleVars?: Record<string, string | number>;
  children: ReactNode;
}

function resolveOfficerActiveKey(pathname: string): string {
  if (pathname.startsWith("/officer/grievances")) return "assignedGrievances";
  return "officerDashboard";
}

export default function OfficerShell({
  pageTitle,
  pageTitleKey = "pages.officerDashboard",
  pageTitleVars,
  children,
}: OfficerShellProps) {
  const pathname = usePathname();

  return (
    <DashboardShell
      items={officerNavItems}
      accountItems={[]}
      activeKey={resolveOfficerActiveKey(pathname)}
      pageTitle={pageTitle}
      pageTitleKey={pageTitleKey}
      pageTitleVars={pageTitleVars}
      portalSubtitleKey="brand.officerSubtitle"
      notificationsHref=""
      unreadNotifications={0}
      footerNoticeKey="common.sidebarNoticeOfficer"
      footerLabelKey="common.footerOfficer"
    >
      {children}
    </DashboardShell>
  );
}
