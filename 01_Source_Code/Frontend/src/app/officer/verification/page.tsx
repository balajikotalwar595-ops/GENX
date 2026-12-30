import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import CommunityVerificationTable from "@/components/officer/CommunityVerificationTable";
import {
  buildVerificationQueue,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Community Verification",
};

export default async function OfficerVerificationPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const { grievances } = await getOfficerGrievancesFromDb();
  const verificationQueue = buildVerificationQueue(grievances);

  return (
    <OfficerShell pageTitleKey="pages.officerVerification">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.verificationTitle"
          descriptionKey="officerOps.verificationDesc"
        />

        <CommunityVerificationTable items={verificationQueue} />
      </div>
    </OfficerShell>
  );
}
