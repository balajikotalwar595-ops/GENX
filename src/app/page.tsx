import DashboardShell from "@/components/dashboard/DashboardShell";
import WelcomeSection from "@/components/dashboard/WelcomeSection";
import StatsGrid from "@/components/dashboard/StatsGrid";
import RecentComplaints from "@/components/dashboard/RecentComplaints";
import QuickActions from "@/components/dashboard/QuickActions";
import MockDataBanner from "@/components/ui/MockDataBanner";
import WorkflowPipeline from "@/components/ui/WorkflowPipeline";
import IncidentGroupsPreview from "@/components/citizen/IncidentGroupsPreview";
import {
  complaintDetails,
  complaintStats,
  illustrativeIncidentGroups,
  quickActions,
  recentComplaints,
} from "@/data/dashboard";

const rejectedCount = complaintDetails.filter((c) => c.status === "Rejected").length;

export default function CitizenDashboardPage() {
  return (
    <DashboardShell pageTitleKey="pages.citizenDashboard" activeKey="dashboard">
      <div className="space-y-6 lg:space-y-7">
        <MockDataBanner
          compact
          titleKey="common.frontendPrototype"
          messageKey="common.bannerDashboard"
        />

        <WelcomeSection />

        <StatsGrid stats={complaintStats} rejectedCount={rejectedCount} />

        {/* Below 2xl: Quick Actions sit above the table. On 2xl+: side-by-side. */}
        <div className="grid grid-cols-1 gap-6 lg:gap-7 2xl:grid-cols-3">
          <div className="order-2 min-w-0 2xl:order-1 2xl:col-span-2">
            <RecentComplaints complaints={recentComplaints} />
          </div>
          <div className="order-1 min-w-0 2xl:order-2">
            <QuickActions actions={quickActions} />
          </div>
        </div>

        <WorkflowPipeline />

        <IncidentGroupsPreview groups={illustrativeIncidentGroups} detailBasePath="/complaints" />
      </div>
    </DashboardShell>
  );
}
