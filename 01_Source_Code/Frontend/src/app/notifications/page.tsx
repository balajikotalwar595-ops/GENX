import type { Metadata } from "next";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import NotificationsClient from "@/components/citizen/NotificationsClient";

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

        <NotificationsClient />
      </div>
    </DashboardShell>
  );
}
