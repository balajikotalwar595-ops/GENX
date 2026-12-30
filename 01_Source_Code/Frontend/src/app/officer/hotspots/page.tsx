import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import HotspotMapView from "@/components/officer/HotspotMapView";
import { getOfficerGrievancesFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Geographic Hotspots",
};

export default async function OfficerHotspotsPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const { grievances } = await getOfficerGrievancesFromDb();

  return (
    <OfficerShell pageTitleKey="pages.officerHotspots">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.hotspotsTitle"
          descriptionKey="officerOps.hotspotsDesc"
        />

        <HotspotMapView grievances={grievances} />
      </div>
    </OfficerShell>
  );
}
