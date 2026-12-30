import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import OfficerSettingsView from "@/components/officer/OfficerSettingsView";

export const metadata: Metadata = {
  title: "Officer Settings (Prototype)",
};

export default function OfficerSettingsPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerSettings">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.settingsTitle"
          descriptionKey="officerOps.settingsDesc"
        />

        <MockDataBanner compact messageKey="common.bannerSettings" />

        <OfficerSettingsView />
      </div>
    </OfficerShell>
  );
}
