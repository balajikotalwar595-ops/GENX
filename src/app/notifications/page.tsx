import type { Metadata } from "next";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import NotificationsClient from "@/components/citizen/NotificationsClient";
import { initialNotifications } from "@/data/dashboard";

export const metadata: Metadata = {
  title: "Notifications",
};

export default function NotificationsPage() {
  return (
    <DashboardShell pageTitleKey="pages.notifications" activeKey="notifications">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="notifications.eyebrow"
          titleKey="notifications.title"
          descriptionKey="notifications.description"
        />

        <MockDataBanner compact messageKey="common.bannerNotifications" />

        <NotificationsClient initialItems={initialNotifications} />
      </div>
    </DashboardShell>
  );
}
