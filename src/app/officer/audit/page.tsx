import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import AuditTimelineView from "@/components/officer/AuditTimelineView";
import {
  buildAuditEvents,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Audit Timeline",
};

export default async function OfficerAuditPage() {
  const { rawRows } = await getOfficerGrievancesFromDb();
  const auditEvents = buildAuditEvents(rawRows);

  return (
    <OfficerShell pageTitleKey="pages.officerAudit">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.auditTitle"
          descriptionKey="officerOps.auditDesc"
        />

        <AuditTimelineView events={auditEvents} />
      </div>
    </OfficerShell>
  );
}
