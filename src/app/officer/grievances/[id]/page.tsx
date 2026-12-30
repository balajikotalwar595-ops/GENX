import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OfficerShell from "@/components/officer/OfficerShell";
import OfficerCaseDetailView from "@/components/officer/OfficerCaseDetailView";
import { getOfficerGrievanceByIdFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Grievance Case Details",
};

export default async function OfficerGrievanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const grievance = await getOfficerGrievanceByIdFromDb(decodeURIComponent(id));

  if (!grievance) {
    notFound();
  }

  return (
    <OfficerShell pageTitleKey="pages.officerCase" pageTitleVars={{ id: grievance.id }}>
      <OfficerCaseDetailView grievance={grievance} />
    </OfficerShell>
  );
}
