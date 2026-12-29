import type { Metadata } from "next";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import SettingsClient from "@/components/citizen/SettingsClient";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <DashboardShell pageTitleKey="pages.settings" activeKey="settings">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="settings.eyebrow"
          titleKey="settings.title"
          descriptionKey="settings.description"
        />

        <MockDataBanner compact messageKey="common.bannerSettings" />

        <SettingsClient />
      </div>
    </DashboardShell>
  );
}
