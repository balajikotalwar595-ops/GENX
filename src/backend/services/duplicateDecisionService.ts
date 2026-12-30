import crypto from "node:crypto";
import { getPrisma } from "@/backend/database/prisma";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import { emitCitizenAndOutboxNotifications } from "@/backend/services/notificationOutboxService";

export type DuplicateDecision = "approve" | "reject";

export interface DuplicateDecisionResult {
  suggestionId: string;
  status: "CONFIRMED" | "DISMISSED";
  incidentId: string | null;
  incidentCreated: boolean;
  linkedComplaintIds: string[];
  decisionNote: string | null;
  decidedAt: string;
  traceId: string;
}

export class DuplicateDecisionError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "ALREADY_DECIDED",
    message: string,
  ) {
    super(message);
    this.name = "DuplicateDecisionError";
  }
}

export async function decideDuplicateSuggestion(params: {
  suggestionId: string;
  decision: DuplicateDecision;
  note?: string;
  actor?: string;
}): Promise<DuplicateDecisionResult> {
  const prisma = getPrisma();
  const traceId = crypto.randomUUID();
  const actor = params.actor ?? "OFFICER";
  const cleanNote = params.note?.trim().slice(0, 500) || null;
  const now = new Date();

  const isUniqueCollision = (err: unknown): boolean =>
    Boolean(
      err &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code?: unknown }).code === "P2002",
    );

  // Retry up to 5 times on unique constraint (P2002) collision when generating INC-YYYY-XXXX IDs.
  let txResult: Awaited<ReturnType<typeof runDecisionTx>> | undefined;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      txResult = await runDecisionTx();
      break;
    } catch (err) {
      if (isUniqueCollision(err) && attempt < 4) continue;
      throw err;
    }
  }
  if (!txResult) {
    throw new Error("Failed to commit duplicate decision after retries.");
  }

  async function runDecisionTx() {
  return prisma.$transaction(async (tx) => {
    const suggestion = await tx.duplicateSuggestion.findUnique({
      where: { id: params.suggestionId },
      include: {
        complaint: {
          select: {
            id: true,
            title: true,
            category: true,
            ward: true,
            department: true,
            policyState: {
              select: {
                categoryId: true,
                taluka: true,
                departmentId: true,
                departmentName: true,
                sensitive: true,
                identityHiding: true,
              },
            },
          },
        },
        candidateComplaint: {
          select: {
            id: true,
            title: true,
            category: true,
            ward: true,
            department: true,
            policyState: {
              select: {
                categoryId: true,
                taluka: true,
                departmentId: true,
                departmentName: true,
                sensitive: true,
                identityHiding: true,
              },
            },
          },
        },
      },
    });

    if (!suggestion) {
      throw new DuplicateDecisionError("NOT_FOUND", "Duplicate suggestion not found.");
    }

    if (params.decision === "reject") {
      await tx.duplicateSuggestion.update({
        where: { id: suggestion.id },
        data: {
          status: "DISMISSED",
          decisionNote: cleanNote,
          decidedAt: now,
        },
      });

      await tx.aiAuditLog.create({
        data: {
          complaintId: suggestion.complaintId,
          actor,
          action: "DUPLICATE_REJECTED",
          reasoning: `Officer dismissed duplicate suggestion linking ${suggestion.complaintId} and ${suggestion.candidateComplaintId}. Both complaints stay separate.`,
          traceId,
          metadataJson: {
            suggestionId: suggestion.id,
            candidateComplaintId: suggestion.candidateComplaintId,
            note: cleanNote,
          },
        },
      });

      return {
        suggestionId: suggestion.id,
        status: "DISMISSED" as const,
        incidentId: null,
        incidentCreated: false,
        linkedComplaintIds: [],
        decisionNote: cleanNote,
        decidedAt: now.toISOString(),
        traceId,
      };
    }

    // Approve: reuse an existing Incident if either complaint is already linked, otherwise create one.
    const existingLink = await tx.incidentComplaint.findFirst({
      where: {
        complaintId: { in: [suggestion.complaintId, suggestion.candidateComplaintId] },
      },
      orderBy: { linkedAt: "asc" },
      select: { incidentId: true },
    });

    const isSensitive = Boolean(
      suggestion.complaint.policyState?.sensitive ||
        suggestion.complaint.policyState?.identityHiding ||
        suggestion.candidateComplaint.policyState?.sensitive ||
        suggestion.candidateComplaint.policyState?.identityHiding,
    );

    let incidentId = existingLink?.incidentId ?? null;
    let incidentCreated = false;

    if (!incidentId) {
      const year = now.getUTCFullYear();
      const incCount = await tx.incident.count();
      let candidate = `INC-${year}-${String(1001 + incCount).padStart(4, "0")}`;
      for (let i = 0; i < 20; i += 1) {
        const exists = await tx.incident.findUnique({ where: { id: candidate }, select: { id: true } });
        if (!exists) break;
        candidate = `INC-${year}-${crypto.randomInt(10000, 99999)}`;
      }
      incidentId = candidate;
      const safeTitle = isSensitive
        ? `[Protected Incident] ${suggestion.complaint.category} — ${suggestion.complaint.policyState?.categoryId ?? "Review"}`
        : redactPiiForLlm(suggestion.complaint.title).slice(0, 140);

      await tx.incident.create({
        data: {
          id: incidentId,
          title: safeTitle,
          categoryId:
            suggestion.complaint.policyState?.categoryId ??
            suggestion.candidateComplaint.policyState?.categoryId ??
            null,
          category: suggestion.complaint.category,
          taluka:
            suggestion.complaint.policyState?.taluka !== "UNCLEAR"
              ? (suggestion.complaint.policyState?.taluka ?? null)
              : null,
          ward: isSensitive ? null : suggestion.complaint.ward,
          areaKey: isSensitive ? "[Masked]" : suggestion.areaKey,
          departmentId: suggestion.complaint.policyState?.departmentId ?? null,
          departmentName:
            suggestion.complaint.policyState?.departmentName ?? suggestion.complaint.department,
          status: "OPEN",
          sensitive: isSensitive,
        },
      });
      incidentCreated = true;
    }

    // Link BOTH complaints to the Incident — never merge, close, or delete either ID.
    for (const cId of [suggestion.complaintId, suggestion.candidateComplaintId]) {
      await tx.incidentComplaint.upsert({
        where: {
          incidentId_complaintId: { incidentId, complaintId: cId },
        },
        create: {
          incidentId,
          complaintId: cId,
          linkedBy: actor,
          sourceSuggestionId: suggestion.id,
        },
        update: {},
      });
    }

    await tx.duplicateSuggestion.update({
      where: { id: suggestion.id },
      data: {
        status: "CONFIRMED",
        incidentId,
        decisionNote: cleanNote,
        decidedAt: now,
      },
    });

    await tx.aiAuditLog.create({
      data: {
        complaintId: suggestion.complaintId,
        actor,
        action: "DUPLICATE_APPROVED_LINKED_INCIDENT",
        reasoning: `Approved duplicate link: ${suggestion.complaintId} and ${suggestion.candidateComplaintId} linked to ${incidentId}. Both individual IDs and timelines preserved (never merged).`,
        traceId,
        metadataJson: {
          suggestionId: suggestion.id,
          incidentId,
          incidentCreated,
          linkedComplaintIds: [suggestion.complaintId, suggestion.candidateComplaintId],
          sensitive: isSensitive,
          note: cleanNote,
        },
      },
    });

    return {
      suggestionId: suggestion.id,
      status: "CONFIRMED" as const,
      incidentId,
      incidentCreated,
      linkedComplaintIds: [suggestion.complaintId, suggestion.candidateComplaintId],
      decisionNote: cleanNote,
      decidedAt: now.toISOString(),
      traceId,
      _notify: {
        isSensitive,
        items: [suggestion.complaint, suggestion.candidateComplaint],
      },
    };
  });
  }

  if (txResult.status === "CONFIRMED" && txResult.incidentId && "_notify" in txResult && txResult._notify) {
    const owners = await prisma.complaint.findMany({
      where: { id: { in: txResult.linkedComplaintIds } },
      select: {
        id: true,
        status: true,
        department: true,
        submittedByUid: true,
        submittedByEmail: true,
      },
    });
    for (const c of owners) {
      await emitCitizenAndOutboxNotifications({
        complaintId: c.id,
        recipientUid: c.submittedByUid,
        recipientEmail: c.submittedByEmail,
        type: "LINKED_TO_INCIDENT",
        title: `Linked to Community Incident ${txResult.incidentId}`,
        message: `Your complaint ${c.id} was linked to shared incident ${txResult.incidentId} for coordinated resolution. Your unique tracking ID and updates remain completely separate.`,
        department: c.department,
        status: c.status,
        sensitive: txResult._notify.isSensitive,
        traceId: txResult.traceId,
      });
    }
  }

  return {
    suggestionId: txResult.suggestionId,
    status: txResult.status,
    incidentId: txResult.incidentId,
    incidentCreated: txResult.incidentCreated,
    linkedComplaintIds: txResult.linkedComplaintIds,
    decisionNote: txResult.decisionNote,
    decidedAt: txResult.decidedAt,
    traceId: txResult.traceId,
  };
}
