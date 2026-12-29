import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import CommunityVerificationTable from "@/components/officer/CommunityVerificationTable";
import { officerVerificationQueue } from "@/data/officer";

export const metadata: Metadata = {
  title: "Community Verification (Officer Prototype)",
};

export default function OfficerVerificationPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerVerification">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.verificationTitle"
          descriptionKey="officerOps.verificationDesc"
        />

        <MockDataBanner messageKey="officerOps.verificationBanner" />

        <CommunityVerificationTable items={officerVerificationQueue} />
      </div>
    </OfficerShell>
  );
}
