import { Suspense } from "react";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import { PageLoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import ComplaintsExplorer from "@/components/citizen/ComplaintsExplorer";
import LocalizedLinkButton from "@/components/ui/LocalizedLinkButton";
import { complaintDetails } from "@/data/dashboard";

export const metadata: Metadata = {
  title: "My Complaints",
};

export default function MyComplaintsPage() {
  return (
    <DashboardShell pageTitleKey="pages.complaints" activeKey="complaints">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="complaints.eyebrow"
          titleKey="complaints.title"
          descriptionKey="complaints.description"
          actions={
            <LocalizedLinkButton
              href="/complaints/new"
              labelKey="nav.submit"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            />
          }
        />

        <MockDataBanner compact messageKey="common.bannerClientFilter" />

        <Suspense fallback={<PageLoadingSkeleton />}>
          <ComplaintsExplorer complaints={complaintDetails} />
        </Suspense>
      </div>
    </DashboardShell>
  );
}
