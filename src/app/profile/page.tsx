import type { Metadata } from "next";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import PersonalInfoSection from "@/components/citizen/PersonalInfoSection";

export const metadata: Metadata = {
  title: "Profile",
};

export default function ProfilePage() {
  return (
    <DashboardShell pageTitleKey="pages.profile" activeKey="profile">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="profile.eyebrow"
          titleKey="profile.title"
          descriptionKey="profile.description"
        />

        <MockDataBanner compact messageKey="common.bannerProfile" />

        <PersonalInfoSection />
      </div>
    </DashboardShell>
  );
}
