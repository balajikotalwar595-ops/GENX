import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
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
  const session = await getVerifiedServerSession();
  if (!session || session.role !== "OFFICER") return null;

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
          demoTimeOffsetHours: rawIntel.policyState.demoTimeOffsetHours,
          slaReminderSentAt: rawIntel.policyState.slaReminderSentAt
            ? rawIntel.policyState.slaReminderSentAt.toISOString()
            : null,
          requiresHumanIntervention: rawIntel.policyState.requiresHumanIntervention,
        }
      : null,
    similarCases: rawIntel?.similarCases ?? [],
    duplicateSuggestions: rawIntel?.duplicateSuggestions ?? [],
    incidents: rawIntel?.incidents ?? [],
    mockWebhooks: (rawIntel?.mockWebhooks ?? []).map((w) => ({
      id: w.id,
      departmentId: w.departmentId,
      departmentName: w.departmentName,
      mockWebhookId: w.mockWebhookId,
      eventType: w.eventType,
      status: w.status,
      traceId: w.traceId,
      createdAt: w.createdAt.toISOString(),
    })),
    simulatedNotifications: (rawIntel?.simulatedNotifications ?? []).map((n) => ({
      id: n.id,
      channel: n.channel,
      eventType: n.eventType,
      recipientMasked: n.recipientMasked,
      language: n.language,
      subject: n.subject,
      bodyPreview: n.bodyPreview,
      status: n.status,
      externalUrl: n.externalUrl,
      traceId: n.traceId,
      createdAt: n.createdAt.toISOString(),
    })),
    auditLogs: (rawIntel?.aiAuditLogs ?? [])
      .slice(-20)
      .reverse()
      .map((l) => ({
        id: l.id,
        actor: l.actor,
        action: l.action,
        model: l.model,
        reasoning: l.reasoning,
        traceId: l.traceId,
        createdAt: l.createdAt.toISOString(),
      })),
    lastAiSuggestion: rawIntel?.lastAiSuggestion ?? null,
  };

  return (
    <OfficerShell pageTitleKey="pages.officerCase" pageTitleVars={{ id: grievance.id }}>
      <OfficerCaseDetailView grievance={grievance} intelligence={intelligence} />
    </OfficerShell>
  );
}
