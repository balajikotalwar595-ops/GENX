import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
import MockDataBanner from "@/components/ui/MockDataBanner";
import LocalizedLinkButton from "@/components/ui/LocalizedLinkButton";
import ComplaintIntakeShell from "@/components/citizen/ComplaintIntakeShell";

export const metadata: Metadata = {
  title: "Submit a Complaint",
};

export default function SubmitComplaintPage() {
  return (
    <DashboardShell pageTitleKey="pages.submit" activeKey="submit">
      <div className="space-y-6">
        <PageHeader
          eyebrowKey="submit.eyebrow"
          titleKey="submit.title"
          descriptionKey="submit.description"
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

        <MockDataBanner titleKey="common.uiPreviewOnly" messageKey="common.bannerSubmit" />

        <ComplaintIntakeShell />
      </div>
    </DashboardShell>
  );
}
