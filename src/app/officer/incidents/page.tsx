import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import IncidentManagementTable from "@/components/officer/IncidentManagementTable";
import { officerIncidents } from "@/data/officer";

export const metadata: Metadata = {
  title: "Incident Management (Officer Prototype)",
};

export default function OfficerIncidentsPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerIncidents">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.incidentsTitle"
          descriptionKey="officerOps.incidentsDesc"
        />

        <MockDataBanner messageKey="officerOps.incidentsBanner" />

        <IncidentManagementTable incidents={officerIncidents} />
      </div>
    </OfficerShell>
  );
}
