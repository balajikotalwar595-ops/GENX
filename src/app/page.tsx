import DashboardShell from "@/components/dashboard/DashboardShell";
import CitizenDashboardClient from "@/components/dashboard/CitizenDashboardClient";
import WorkflowPipeline from "@/components/ui/WorkflowPipeline";
import IncidentGroupsPreview from "@/components/citizen/IncidentGroupsPreview";
import {
  complaintDetails,
  illustrativeIncidentGroups,
  quickActions,
} from "@/data/dashboard";

export default function CitizenDashboardPage() {
  return (
    <DashboardShell pageTitleKey="pages.citizenDashboard" activeKey="dashboard">
      <div className="space-y-6 lg:space-y-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <p className="font-serif text-xl font-semibold tracking-tight text-fg sm:text-2xl">
            Welcome, <span className="text-brand-600 dark:text-brand-400">Citizen</span>
          </p>
          <span className="text-xs font-medium tracking-wide text-fg-muted">
            NEXTCIV Citizen Services
          </span>
        </div>

        <CitizenDashboardClient
          sampleComplaints={complaintDetails}
          quickActions={quickActions}
        />

        <WorkflowPipeline />

        <IncidentGroupsPreview groups={illustrativeIncidentGroups} detailBasePath="/complaints" />
      </div>
    </DashboardShell>
  );
}
