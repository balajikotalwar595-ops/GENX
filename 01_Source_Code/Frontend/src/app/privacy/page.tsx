import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import LocalizedLinkButton from "@/components/ui/LocalizedLinkButton";
import PrivacyPolicyView from "@/components/citizen/PrivacyPolicyView";

export const metadata: Metadata = {
  title: "Privacy & Policy",
  description:
    "NEXTCIV Citizen Privacy Policy, AI Ethics, PII Redaction, and Security Architecture.",
};

export default function PrivacyPolicyPage() {
  return (
    <DashboardShell pageTitleKey="pages.privacy" activeKey="privacy">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="privacy.eyebrow"
          titleKey="privacy.title"
          descriptionKey="privacy.description"
          actions={
            <LocalizedLinkButton
              href="/"
              labelKey="common.backToDashboard"
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            />
          }
        />

        <PrivacyPolicyView />
      </div>
    </DashboardShell>
  );
}
