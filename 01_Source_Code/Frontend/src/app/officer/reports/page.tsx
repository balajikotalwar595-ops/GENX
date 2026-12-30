import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import OfficerAnalytics from "@/components/officer/OfficerAnalytics";
import {
  buildTrendData,
  buildVerificationQueue,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reports & Analytics",
};

export default async function OfficerReportsPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const { grievances } = await getOfficerGrievancesFromDb();
  const verificationQueue = buildVerificationQueue(grievances);
  const trendData = buildTrendData(grievances);

  return (
    <OfficerShell pageTitleKey="pages.officerReports">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.reportsTitle"
          descriptionKey="officerOps.reportsDesc"
        />

        <OfficerAnalytics
          grievances={grievances}
          verifications={verificationQueue}
          trend={trendData}
        />
      </div>
    </OfficerShell>
  );
}
