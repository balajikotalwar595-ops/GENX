import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import ResolutionHistoryTable from "@/components/officer/ResolutionHistoryTable";
import {
  buildResolutionHistory,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Resolution History",
};

export default async function OfficerHistoryPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const { grievances } = await getOfficerGrievancesFromDb();
  const resolutionHistory = buildResolutionHistory(grievances);

  return (
    <OfficerShell pageTitleKey="pages.officerHistory">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.historyTitle"
          descriptionKey="officerOps.historyDesc"
        />

        <ResolutionHistoryTable items={resolutionHistory} />
      </div>
    </OfficerShell>
  );
}
