import type { Metadata } from "next";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import { listPolicyOverview } from "@/backend/services/policyActivationService";
import OfficerShell from "@/components/officer/OfficerShell";
import PageHeader from "@/components/ui/PageHeader";
import PolicyVersionsView from "@/components/officer/PolicyVersionsView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Policy Versions",
};

export default async function OfficerPoliciesPage() {
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

  const overview = await listPolicyOverview();

  return (
    <OfficerShell pageTitleKey="pages.officerPolicies">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="officer.eyebrow"
          titleKey="policyOps.pageTitle"
          descriptionKey="policyOps.pageDesc"
        />
        <PolicyVersionsView initialOverview={overview} />
      </div>
    </OfficerShell>
  );
}
