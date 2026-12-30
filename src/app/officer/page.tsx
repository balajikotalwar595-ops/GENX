import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import OfficerDashboardView from "@/components/officer/OfficerDashboardView";
import {
  buildDepartmentPerformance,
  buildSlaRecords,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Officer Operations Overview",
};

export default async function OfficerDashboardPage() {
  const { grievances, incidents, rawRows } = await getOfficerGrievancesFromDb();
  const slaRecords = buildSlaRecords(rawRows);
  const departmentPerformance = buildDepartmentPerformance(grievances, slaRecords);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <OfficerShell pageTitleKey="pages.officerDashboard">
      <OfficerDashboardView
        grievances={grievances}
        incidents={incidents}
        slaRecords={slaRecords}
        departmentPerformance={departmentPerformance}
        todayIso={todayIso}
      />
    </OfficerShell>
  );
}
