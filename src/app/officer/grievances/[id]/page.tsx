import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OfficerShell from "@/components/officer/OfficerShell";
import OfficerCaseDetailView from "@/components/officer/OfficerCaseDetailView";
import type { SerializedOfficerIntelligence } from "@/components/officer/OfficerIntelligencePanel";
import { getComplaintIntelligenceForOfficer } from "@/backend/services/complaintIntelligenceService";
import { getOfficerGrievanceByIdFromDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Grievance Case Details",
};

export default async function OfficerGrievanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const [grievance, rawIntel] = await Promise.all([
    getOfficerGrievanceByIdFromDb(decodedId),
    getComplaintIntelligenceForOfficer(decodedId),
  ]);

  if (!grievance) {
    notFound();
  }

  const intelligence: SerializedOfficerIntelligence = {
    policyState: rawIntel?.policyState
      ? {
          policyVersion: rawIntel.policyState.policyVersion,
          categoryId: rawIntel.policyState.categoryId,
          taluka: rawIntel.policyState.taluka,
          departmentId: rawIntel.policyState.departmentId,
          departmentName: rawIntel.policyState.departmentName,
          assignee: rawIntel.policyState.assignee,
          slaDays: rawIntel.policyState.slaDays,
          dueAt: rawIntel.policyState.dueAt.toISOString(),
          needsHumanReview: rawIntel.policyState.needsHumanReview,
          reviewReason: rawIntel.policyState.reviewReason,
          sensitive: rawIntel.policyState.sensitive,
          identityHiding: rawIntel.policyState.identityHiding,
          autoResolutionAllowed: rawIntel.policyState.autoResolutionAllowed,
          escalationLevel: rawIntel.policyState.escalationLevel,
          evidenceMode: rawIntel.policyState.evidenceMode,
          missingOrInvalidFields: rawIntel.policyState.missingOrInvalidFields,
        }
      : null,
    similarCases: rawIntel?.similarCases ?? [],
    duplicateSuggestions: rawIntel?.duplicateSuggestions ?? [],
    lastAiSuggestion: rawIntel?.lastAiSuggestion ?? null,
  };

  return (
    <OfficerShell pageTitleKey="pages.officerCase" pageTitleVars={{ id: grievance.id }}>
      <OfficerCaseDetailView grievance={grievance} intelligence={intelligence} />
    </OfficerShell>
  );
}
