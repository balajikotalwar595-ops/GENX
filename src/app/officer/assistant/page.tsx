import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import { getOfficerGrievancesFromDb } from "@/backend/services/officerService";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import OfficerAssistantView from "@/components/officer/OfficerAssistantView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Officer AI Assistant",
};

export default async function OfficerAssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ caseId?: string }>;
}) {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const [{ grievances }, params] = await Promise.all([
    getOfficerGrievancesFromDb(),
    searchParams,
  ]);

  const caseOptions = grievances.map((g) => ({
    id: g.id,
    title: g.title,
    status: g.status,
  }));

  return (
    <OfficerShell pageTitleKey="pages.officerAssistant">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerAssistant.pageTitle"
          descriptionKey="officerAssistant.pageDesc"
        />
        <OfficerAssistantView
          cases={caseOptions}
          initialCaseId={params.caseId?.trim()}
        />
      </div>
    </OfficerShell>
  );
}
