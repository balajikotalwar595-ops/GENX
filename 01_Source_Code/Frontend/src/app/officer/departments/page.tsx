import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import DepartmentPerformanceView from "@/components/officer/DepartmentPerformanceView";
import {
  buildSlaRecords,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";
import { getPredictiveSlaInsights } from "@/backend/services/predictiveSlaService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Department Performance",
};

export default async function OfficerDepartmentsPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const [{ grievances, rawRows }, predictiveInsights] = await Promise.all([
    getOfficerGrievancesFromDb(),
    getPredictiveSlaInsights(),
  ]);
  const slaRecords = buildSlaRecords(rawRows);

  return (
    <OfficerShell pageTitleKey="pages.officerDepartments">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.departmentsTitle"
          descriptionKey="officerOps.departmentsDesc"
        />

        <DepartmentPerformanceView
          grievances={grievances}
          slaRecords={slaRecords}
          predictiveInsights={predictiveInsights}
        />
      </div>
    </OfficerShell>
  );
}
