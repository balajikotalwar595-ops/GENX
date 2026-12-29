import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OfficerShell from "@/components/officer/OfficerShell";
import OfficerCaseDetailView from "@/components/officer/OfficerCaseDetailView";
import { getOfficerGrievanceById } from "@/data/officer";

export const metadata: Metadata = {
  title: "Grievance Case Details (Officer Prototype)",
};

export default async function OfficerGrievanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const grievance = getOfficerGrievanceById(id);

  if (!grievance) {
    notFound();
  }

  return (
    <OfficerShell pageTitleKey="pages.officerCase" pageTitleVars={{ id: grievance.id }}>
      <OfficerCaseDetailView grievance={grievance} />
    </OfficerShell>
  );
}
