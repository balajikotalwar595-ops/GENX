import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OfficerShell from "@/components/officer/OfficerShell";
import IncidentDetailPanel from "@/components/officer/IncidentDetailPanel";
import { getOfficerIncidentByIdFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Incident Details",
};

export default async function OfficerIncidentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { incident, relatedGrievances } = await getOfficerIncidentByIdFromDb(
    decodeURIComponent(id),
  );

  if (!incident) {
    notFound();
  }

  return (
    <OfficerShell pageTitleKey="pages.officerIncidentDetail" pageTitleVars={{ id: incident.id }}>
      <IncidentDetailPanel incident={incident} relatedGrievances={relatedGrievances} />
    </OfficerShell>
  );
}
