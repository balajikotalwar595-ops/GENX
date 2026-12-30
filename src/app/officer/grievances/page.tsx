import { Suspense } from "react";
import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import { PageLoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import OfficerGrievancesTable from "@/components/officer/OfficerGrievancesTable";
import { getOfficerGrievancesFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Assigned Grievances",
};

export default async function OfficerGrievancesPage() {
  const { grievances } = await getOfficerGrievancesFromDb();

  return (
    <OfficerShell pageTitleKey="pages.officerGrievances">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officer.queueTitle"
          descriptionKey="officer.queueDesc"
        />

        <Suspense fallback={<PageLoadingSkeleton />}>
          <OfficerGrievancesTable grievances={grievances} />
        </Suspense>
      </div>
    </OfficerShell>
  );
}
