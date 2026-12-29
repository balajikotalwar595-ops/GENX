import DashboardShell from "@/components/dashboard/DashboardShell";
import WelcomeSection from "@/components/dashboard/WelcomeSection";
import StatsGrid from "@/components/dashboard/StatsGrid";
import RecentComplaints from "@/components/dashboard/RecentComplaints";
import QuickActions from "@/components/dashboard/QuickActions";
import { citizen, complaintStats, quickActions, recentComplaints } from "@/data/dashboard";

export default function CitizenDashboardPage() {
  return (
    <DashboardShell citizen={citizen}>
      <div className="space-y-6 lg:space-y-8">
        <WelcomeSection />
        <StatsGrid stats={complaintStats} />
        {/* Below 2xl: Quick Actions sit above the table (full width). On 2xl+: side-by-side. */}
        <div className="grid grid-cols-1 gap-6 lg:gap-8 2xl:grid-cols-3">
          <div className="order-2 min-w-0 2xl:order-1 2xl:col-span-2">
            <RecentComplaints complaints={recentComplaints} />
          </div>
          <div className="order-1 min-w-0 2xl:order-2">
            <QuickActions actions={quickActions} />
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
