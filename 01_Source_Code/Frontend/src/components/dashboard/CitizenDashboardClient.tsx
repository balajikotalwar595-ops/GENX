"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import WelcomeSection from "./WelcomeSection";
import StatsGrid from "./StatsGrid";
import RecentComplaints from "./RecentComplaints";
import QuickActions from "./QuickActions";
import {
  COMPLAINTS_UPDATED_EVENT,
  fetchComplaintsFromApi,
} from "@/lib/complaintStore";
import {
  getUnreadNotificationsCount,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/notificationStore";
import type { ComplaintDetail, QuickAction, StatItem } from "@/types/dashboard";

interface CitizenDashboardClientProps {
  quickActions: QuickAction[];
}

export default function CitizenDashboardClient({
  quickActions,
}: CitizenDashboardClientProps) {
  const { user, loading: authLoading } = useAuth();
  const [submittedComplaints, setSubmittedComplaints] = useState<ComplaintDetail[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const syncComplaints = async (): Promise<void> => {
      const dbRows = await fetchComplaintsFromApi(user?.email ?? undefined);
      if (!active) return;
      setSubmittedComplaints(dbRows);
    };
    const syncNotifications = (): void => {
      setUnreadNotifications(getUnreadNotificationsCount());
    };
    const syncAll = (): void => {
      void syncComplaints();
      syncNotifications();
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
  }, [authLoading, user?.email]);

  const submittedIdSet = useMemo(
    () => new Set(submittedComplaints.map((c) => c.id)),
    [submittedComplaints],
  );

  const { stats, rejectedCount } = useMemo(() => {
    const total = submittedComplaints.length;
    const pending = submittedComplaints.filter((c) => c.status === "Pending").length;
    const inProgress = submittedComplaints.filter((c) => c.status === "In Progress").length;
    const resolved = submittedComplaints.filter((c) => c.status === "Resolved").length;
    const rejected = submittedComplaints.filter((c) => c.status === "Rejected").length;

    const computed: StatItem[] = [
      { key: "total", label: "Total Complaints", value: total, helper: "", tone: "brand" },
      { key: "pending", label: "Pending", value: pending, helper: "", tone: "amber" },
      { key: "inProgress", label: "In Progress", value: inProgress, helper: "", tone: "sky" },
      { key: "resolved", label: "Resolved", value: resolved, helper: "", tone: "emerald" },
    ];
    return { stats: computed, rejectedCount: rejected };
  }, [submittedComplaints]);

  const recentList = useMemo(() => submittedComplaints.slice(0, 6), [submittedComplaints]);
  const latestSubmittedId = submittedComplaints[0]?.id;

  return (
    <>
      <WelcomeSection />

      <StatsGrid stats={stats} rejectedCount={rejectedCount} />

      {/* Below 2xl: Quick Actions sit above the table. On 2xl+: side-by-side. */}
      <div className="grid grid-cols-1 gap-6 lg:gap-7 2xl:grid-cols-3">
        <div className="order-2 min-w-0 2xl:order-1 2xl:col-span-2">
          <RecentComplaints complaints={recentList} submittedIds={submittedIdSet} />
        </div>
        <div className="order-1 min-w-0 2xl:order-2">
          <QuickActions
            actions={quickActions}
            unreadNotifications={unreadNotifications}
            latestComplaintId={latestSubmittedId}
          />
        </div>
      </div>
    </>
  );
}
