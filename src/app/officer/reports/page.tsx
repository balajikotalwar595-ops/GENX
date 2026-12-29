import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import OfficerAnalytics from "@/components/officer/OfficerAnalytics";
import {
  illustrativeTrendData,
  officerGrievances,
  officerVerificationQueue,
} from "@/data/officer";

export const metadata: Metadata = {
  title: "Reports & Analytics (Officer Prototype)",
};

export default function OfficerReportsPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerReports">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.reportsTitle"
          descriptionKey="officerOps.reportsDesc"
        />

        <MockDataBanner messageKey="officerOps.reportsBanner" />

        <OfficerAnalytics
          grievances={officerGrievances}
          verifications={officerVerificationQueue}
          trend={illustrativeTrendData}
        />
      </div>
    </OfficerShell>
  );
}
