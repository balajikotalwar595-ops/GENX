import { Suspense } from "react";
import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import { PageLoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import OfficerGrievancesTable from "@/components/officer/OfficerGrievancesTable";
import { officerGrievances } from "@/data/officer";

export const metadata: Metadata = {
  title: "Assigned Grievances (Prototype)",
};

export default function OfficerGrievancesPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerGrievances">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officer.queueTitle"
          descriptionKey="officer.queueDesc"
        />

        <MockDataBanner
          titleKey="officer.bannerQueueTitle"
          messageKey="officer.bannerQueue"
        />

        <Suspense fallback={<PageLoadingSkeleton />}>
          <OfficerGrievancesTable grievances={officerGrievances} />
        </Suspense>
      </div>
    </OfficerShell>
  );
}
