import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OfficerShell from "@/components/officer/OfficerShell";
import IncidentDetailPanel from "@/components/officer/IncidentDetailPanel";
import { getOfficerIncidentById, officerGrievances } from "@/data/officer";

export const metadata: Metadata = {
  title: "Incident Details (Officer Prototype)",
};

export default async function OfficerIncidentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const incident = getOfficerIncidentById(id);

  if (!incident) {
    notFound();
  }

  const related = officerGrievances.filter((g) => incident.relatedGrievanceIds.includes(g.id));

  return (
    <OfficerShell pageTitleKey="pages.officerIncidentDetail" pageTitleVars={{ id: incident.id }}>
      <IncidentDetailPanel incident={incident} relatedGrievances={related} />
    </OfficerShell>
  );
}
