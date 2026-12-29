import type { Metadata } from "next";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import AuditTimelineView from "@/components/officer/AuditTimelineView";
import { officerAuditEvents } from "@/data/officer";

export const metadata: Metadata = {
  title: "Audit Timeline (Officer Prototype)",
};

export default function OfficerAuditPage() {
  return (
    <OfficerShell pageTitleKey="pages.officerAudit">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="officerOps.auditTitle"
          descriptionKey="officerOps.auditDesc"
        />

        <MockDataBanner messageKey="officerOps.auditBanner" />

        <AuditTimelineView events={officerAuditEvents} />
      </div>
    </OfficerShell>
  );
}
