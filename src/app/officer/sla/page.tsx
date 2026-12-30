import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import SlaEscalationsView from "@/components/officer/SlaEscalationsView";
import {
  buildSlaRecords,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SLA & Escalations",
};

export default async function OfficerSlaPage() {
  const { rawRows } = await getOfficerGrievancesFromDb();
  const slaRecords = buildSlaRecords(rawRows);

  return (
    <OfficerShell pageTitleKey="pages.officerSla">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.slaTitle"
          descriptionKey="officerOps.slaDesc"
        />

        <SlaEscalationsView records={slaRecords} />
      </div>
    </OfficerShell>
  );
}
