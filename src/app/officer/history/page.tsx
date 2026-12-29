import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import ResolutionHistoryTable from "@/components/officer/ResolutionHistoryTable";
import { officerResolutionHistory } from "@/data/officer";

export const metadata: Metadata = {
  title: "Resolution History (Officer Prototype)",
};

export default function OfficerHistoryPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerHistory">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.historyTitle"
          descriptionKey="officerOps.historyDesc"
        />

        <MockDataBanner compact messageKey="common.bannerClientFilter" />

        <ResolutionHistoryTable items={officerResolutionHistory} />
      </div>
    </OfficerShell>
  );
}
