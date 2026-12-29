import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import SlaEscalationsView from "@/components/officer/SlaEscalationsView";
import { officerSlaRecords } from "@/data/officer";

export const metadata: Metadata = {
  title: "SLA & Escalations (Officer Prototype)",
};

export default function OfficerSlaPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerSla">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.slaTitle"
          descriptionKey="officerOps.slaDesc"
        />

        <MockDataBanner messageKey="officerOps.slaBanner" />

        <SlaEscalationsView records={officerSlaRecords} />
      </div>
    </OfficerShell>
  );
}
