import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import DepartmentPerformanceView from "@/components/officer/DepartmentPerformanceView";
import {
  buildSlaRecords,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Department Performance",
};

export default async function OfficerDepartmentsPage() {
  const { grievances, rawRows } = await getOfficerGrievancesFromDb();
  const slaRecords = buildSlaRecords(rawRows);

  return (
    <OfficerShell pageTitleKey="pages.officerDepartments">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.departmentsTitle"
          descriptionKey="officerOps.departmentsDesc"
        />

        <DepartmentPerformanceView grievances={grievances} slaRecords={slaRecords} />
      </div>
    </OfficerShell>
  );
}
