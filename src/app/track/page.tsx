import type { Metadata } from "next";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import TrackComplaintClient from "@/components/citizen/TrackComplaintClient";
import { complaintDetails } from "@/data/dashboard";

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

        <MockDataBanner compact messageKey="common.bannerTrack" />

        <TrackComplaintClient complaints={complaintDetails} />
      </div>
    </DashboardShell>
  );
}
