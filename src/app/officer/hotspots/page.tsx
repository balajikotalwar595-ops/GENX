import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import HotspotMapView from "@/components/officer/HotspotMapView";
import { officerGrievances } from "@/data/officer";

export const metadata: Metadata = {
  title: "Geographic Hotspots (Officer Prototype)",
};

export default function OfficerHotspotsPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerHotspots">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.hotspotsTitle"
          descriptionKey="officerOps.hotspotsDesc"
        />

        <MockDataBanner messageKey="officerOps.hotspotsBanner" />

        <HotspotMapView grievances={officerGrievances} />
      </div>
    </OfficerShell>
  );
}
