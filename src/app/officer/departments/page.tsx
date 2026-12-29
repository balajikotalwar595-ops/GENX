import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import DepartmentPerformanceView from "@/components/officer/DepartmentPerformanceView";
import { officerGrievances } from "@/data/officer";

export const metadata: Metadata = {
  title: "Department Performance (Officer Prototype)",
};

export default function OfficerDepartmentsPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerDepartments">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.departmentsTitle"
          descriptionKey="officerOps.departmentsDesc"
        />

        <MockDataBanner messageKey="officerOps.departmentsBanner" />

        <DepartmentPerformanceView grievances={officerGrievances} />
      </div>
    </OfficerShell>
  );
}
