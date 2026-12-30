import type { Metadata } from "next";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import TrackComplaintClient from "@/components/citizen/TrackComplaintClient";

export const metadata: Metadata = {
  title: "Track Complaint",
};

export default function TrackComplaintPage() {
  return (
    <DashboardShell pageTitleKey="pages.track" activeKey="track">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="track.eyebrow"
          titleKey="track.title"
          descriptionKey="track.description"
        />

        <TrackComplaintClient />
      </div>
    </DashboardShell>
  );
}
