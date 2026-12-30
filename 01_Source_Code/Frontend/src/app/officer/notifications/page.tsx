import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import OfficerNotificationsView from "@/components/officer/OfficerNotificationsView";
import { getOfficerNotificationsFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Officer Notifications",
};

export default async function OfficerNotificationsPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const notifications = await getOfficerNotificationsFromDb();

  return (
    <OfficerShell pageTitleKey="pages.officerNotifications">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          title="Operational Notifications"
          description="Live citizen complaint submissions, critical cases, SLA escalations, and workflow updates from PostgreSQL."
        />

        <OfficerNotificationsView initialNotifications={notifications} />
      </div>
    </OfficerShell>
  );
}
