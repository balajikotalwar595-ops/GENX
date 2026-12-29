import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import OfficerDashboardView from "@/components/officer/OfficerDashboardView";
import { illustrativeIncidentGroups } from "@/data/dashboard";
import { officerGrievances } from "@/data/officer";

export const metadata: Metadata = {
  title: "Officer Dashboard (Prototype)",
};

export default function OfficerDashboardPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerDashboard">
      <OfficerDashboardView
        grievances={officerGrievances}
        incidentGroups={illustrativeIncidentGroups}
      />
    </OfficerShell>
  );
}
