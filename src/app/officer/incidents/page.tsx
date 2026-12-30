import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import IncidentManagementTable from "@/components/officer/IncidentManagementTable";
import { getOfficerGrievancesFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Incident Management",
};

export default async function OfficerIncidentsPage() {
  const { incidents } = await getOfficerGrievancesFromDb();

  return (
    <OfficerShell pageTitleKey="pages.officerIncidents">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.incidentsTitle"
          descriptionKey="officerOps.incidentsDesc"
        />

        <IncidentManagementTable incidents={incidents} />
      </div>
    </OfficerShell>
  );
}
