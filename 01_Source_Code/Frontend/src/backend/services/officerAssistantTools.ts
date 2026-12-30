import crypto from "node:crypto";
import { getPrisma } from "@/backend/database/prisma";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import {
  formatMaskedTalukaLocation,
  resolveTalukaCentroid,
  stripSensitiveEvidenceMetadata,
} from "@/backend/security/sensitiveMasking";
import {
  computeSlaSnapshotFromState,
  executeEscalateTool,
  executeSendMockWebhookTool,
} from "@/backend/services/agentPolicyGuard";
import { runProactiveSlaSweep } from "@/backend/services/predictiveSlaService";
import { findSimilarGrievances } from "@/backend/services/ragSearchService";
import type { Prisma } from "@/generated/prisma/client";
import type { EvidenceMetadata } from "@/types/dashboard";
import type {
  OfficerActionToolName,
  OfficerPendingAction,
  OfficerToolResultCard,
} from "@/backend/validators/officerAssistant";

const AI_ACTOR = "AI_SYSTEM";

async function logAssistantToolAudit(params: {
  complaintId?: string | null;
  action: string;
  model: string | null;
  traceId: string;
  reasoning: string;
  policyVersion?: string | null;
  allowed: boolean;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const prisma = getPrisma();
    await prisma.aiAuditLog.create({
      data: {
        complaintId: params.complaintId ?? null,
        actor: AI_ACTOR,
        action: params.action,
        model: params.model,
        confidence: params.allowed ? 1 : 0,
        reasoning: params.reasoning.slice(0, 500),
        policyVersion: params.policyVersion ?? null,
        traceId: params.traceId,
        metadataJson: {
          allowed: params.allowed,
          ...(params.metadata ?? {}),
        } as Prisma.InputJsonValue,
      },
    });
  } catch {
    // Non-fatal: do not break read-only tool call if audit write experiences a transient error
  }
}

function isProtectedPolicy(
  ps: { sensitive: boolean; identityHiding: boolean; autoResolutionAllowed: boolean } | null,
): boolean {
  if (!ps) return false;
  return Boolean(ps.sensitive || ps.identityHiding || !ps.autoResolutionAllowed);
}

export async function runSearchSimilarCasesTool(params: {
  query: string;
  limit?: number;
  traceId: string;
  model: string | null;
}): Promise<{ card: OfficerToolResultCard; matches: Array<Record<string, unknown>> }> {
  const safeLimit = Math.max(1, Math.min(8, params.limit ?? 5));
  const safeQuery = redactPiiForLlm(params.query).trim().slice(0, 500);
  if (safeQuery.length < 2) {
    const card: OfficerToolResultCard = {
      toolName: "searchSimilarCases",
      allowed: false,
      summary: "Query too short after PII redaction.",
    };
    return { card, matches: [] };
  }

  try {
    const res = await findSimilarGrievances({ query: safeQuery, limit: safeLimit });
    const matches = res.matches.map((m) => {
      const protectedRow = Boolean(m.masked || m.sensitive || m.identityHiding);
      return {
        grievanceId: m.grievanceId,
        categoryId: m.categoryId,
        similarityPercent: Math.round(m.similarityScore * 100),
        status: m.status,
        masked: protectedRow,
        complaintText: protectedRow
          ? "[Protected historical case — details masked by policy]"
          : redactPiiForLlm(m.complaintText).slice(0, 220),
        resolutionText: protectedRow
          ? null
          : m.resolutionText
            ? redactPiiForLlm(m.resolutionText).slice(0, 220)
            : null,
      };
    });

    const card: OfficerToolResultCard = {
      toolName: "searchSimilarCases",
      allowed: true,
      masked: matches.some((m) => Boolean(m.masked)),
      summary: `Found ${matches.length} historical match(es) via pgvector cosine search.`,
      data: { count: matches.length, ids: matches.map((m) => m.grievanceId) },
    };
    await logAssistantToolAudit({
      action: "ASSISTANT_TOOL_SEARCH_SIMILAR_CASES",
      model: params.model,
      traceId: params.traceId,
      allowed: true,
      reasoning: card.summary,
      metadata: { count: matches.length },
    });
    return { card, matches };
  } catch {
    const card: OfficerToolResultCard = {
      toolName: "searchSimilarCases",
      allowed: false,
      summary: "Historical similarity search temporarily unavailable (embedding quota or timeout).",
    };
    await logAssistantToolAudit({
      action: "ASSISTANT_TOOL_SEARCH_SIMILAR_CASES",
      model: params.model,
      traceId: params.traceId,
      allowed: false,
      reasoning: card.summary,
    });
    return { card, matches: [] };
  }
}

export async function runGetCaseDetailsTool(params: {
  complaintId: string;
  traceId: string;
  model: string | null;
}): Promise<{ card: OfficerToolResultCard; details: Record<string, unknown> | null }> {
  const prisma = getPrisma();
  const q = params.complaintId.trim();
  const row = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: q, mode: "insensitive" } },
        { ticketCode: { equals: q, mode: "insensitive" } },
      ],
    },
    include: {
      policyState: true,
      incidentLinks: { select: { incidentId: true } },
      evidence: {
        select: {
          id: true,
          fileName: true,
          kind: true,
          sizeLabel: true,
          metadataJson: true,
        },
      },
    },
  });

  if (!row) {
    const card: OfficerToolResultCard = {
      toolName: "getCaseDetails",
      allowed: false,
      summary: `Case "${q}" was not found.`,
    };
    await logAssistantToolAudit({
      action: "ASSISTANT_TOOL_GET_CASE_DETAILS",
      model: params.model,
      traceId: params.traceId,
      allowed: false,
      reasoning: card.summary,
    });
    return { card, details: null };
  }

  const protectedCase = isProtectedPolicy(row.policyState);
  const maskedLoc = protectedCase
    ? formatMaskedTalukaLocation(row.policyState?.taluka)
    : null;
  const coords = protectedCase
    ? resolveTalukaCentroid(row.policyState?.taluka)
    : { lat: row.lat, lng: row.lng };

  // Never include submitter name, email, or UID; for sensitive cases mask all free text, location & EXIF.
  const details: Record<string, unknown> = {
    id: row.id,
    status: row.status,
    workflowStatus: row.workflowStatus,
    priority: row.priority,
    category: row.category,
    department: row.department,
    submittedOn: row.createdAt.toISOString().slice(0, 10),
    masked: protectedCase,
    title: protectedCase ? "[Protected case — title withheld]" : redactPiiForLlm(row.title),
    description: protectedCase
      ? "[Protected case — description withheld by policy]"
      : redactPiiForLlm(row.description).slice(0, 800),
    ward: maskedLoc ? maskedLoc.ward : row.ward,
    location: maskedLoc ? maskedLoc.location : redactPiiForLlm(row.location),
    landmark: protectedCase ? undefined : row.landmark ? redactPiiForLlm(row.landmark) : undefined,
    coordinates: coords,
    policyVersion: row.policyState?.policyVersion ?? null,
    categoryId: row.policyState?.categoryId ?? null,
    needsHumanReview: row.policyState?.needsHumanReview ?? false,
    escalationLevel: row.policyState?.escalationLevel ?? 0,
    linkedIncidentIds: row.incidentLinks.map((l) => l.incidentId),
    evidence: row.evidence.map((ev) => ({
      id: ev.id,
      kind: ev.kind,
      sizeLabel: ev.sizeLabel,
      metadata: protectedCase
        ? stripSensitiveEvidenceMetadata((ev.metadataJson as EvidenceMetadata | null) ?? undefined)
        : undefined,
    })),
  };

  const card: OfficerToolResultCard = {
    toolName: "getCaseDetails",
    allowed: true,
    masked: protectedCase,
    summary: protectedCase
      ? `Loaded masked policy metadata for ${row.id} (sensitive content withheld from LLM).`
      : `Loaded ${row.id} (${row.status}, ${row.priority}, ${row.department}).`,
    data: { id: row.id, status: row.status, masked: protectedCase },
  };
  await logAssistantToolAudit({
    complaintId: row.id,
    action: "ASSISTANT_TOOL_GET_CASE_DETAILS",
    model: params.model,
    policyVersion: row.policyState?.policyVersion ?? null,
    traceId: params.traceId,
    allowed: true,
    reasoning: card.summary,
    metadata: { masked: protectedCase },
  });
  return { card, details };
}

export async function runGetSlaStatusTool(params: {
  complaintId: string;
  traceId: string;
  model: string | null;
}): Promise<{ card: OfficerToolResultCard; sla: Record<string, unknown> | null }> {
  const prisma = getPrisma();
  const q = params.complaintId.trim();
  const row = await prisma.complaint.findFirst({
    where: {
      OR: [
        { id: { equals: q, mode: "insensitive" } },
        { ticketCode: { equals: q, mode: "insensitive" } },
      ],
    },
    select: { id: true, status: true, policyState: true },
  });

  if (!row || !row.policyState) {
    const card: OfficerToolResultCard = {
      toolName: "getSlaStatus",
      allowed: false,
      summary: `No policy SLA state found for "${q}".`,
    };
    await logAssistantToolAudit({
      action: "ASSISTANT_TOOL_GET_SLA_STATUS",
      model: params.model,
      traceId: params.traceId,
      allowed: false,
      reasoning: card.summary,
    });
    return { card, sla: null };
  }

  const ps = row.policyState;
  const snap = computeSlaSnapshotFromState({
    complaintId: row.id,
    status: row.status,
    policyVersion: ps.policyVersion,
    originalSubmittedAt: ps.originalSubmittedAt,
    dueAt: ps.dueAt,
    demoTimeOffsetHours: ps.demoTimeOffsetHours,
    slaReminderSentAt: ps.slaReminderSentAt,
    escalationLevel: ps.escalationLevel,
    supervisorEscalationHours: ps.supervisorEscalationHours,
    seniorEscalationHours: ps.seniorEscalationHours,
    escalationTimerStartedAt: ps.escalationTimerStartedAt,
    lastEscalationTriggerKey: ps.lastEscalationTriggerKey,
    requiresHumanIntervention: ps.requiresHumanIntervention,
    sensitive: ps.sensitive,
    identityHiding: ps.identityHiding,
    needsHumanReview: ps.needsHumanReview,
  });

  const card: OfficerToolResultCard = {
    toolName: "getSlaStatus",
    allowed: true,
    masked: isProtectedPolicy(ps),
    summary: snap.isOverdue
      ? `${row.id} is overdue by ${Math.abs(snap.remainingHours)}h (L${snap.escalationLevel}, escalationDue=${snap.escalationDue}).`
      : `${row.id} has ${snap.remainingHours}h remaining (reminderDue=${snap.reminderDue}).`,
    data: { complaintId: row.id, isOverdue: snap.isOverdue, remainingHours: snap.remainingHours },
  };
  await logAssistantToolAudit({
    complaintId: row.id,
    action: "ASSISTANT_TOOL_GET_SLA_STATUS",
    model: params.model,
    policyVersion: ps.policyVersion,
    traceId: params.traceId,
    allowed: true,
    reasoning: card.summary,
  });
  return { card, sla: { ...snap } };
}

export async function runListOverdueCasesTool(params: {
  limit?: number;
  traceId: string;
  model: string | null;
}): Promise<{ card: OfficerToolResultCard; cases: Array<Record<string, unknown>> }> {
  const prisma = getPrisma();
  const safeLimit = Math.max(1, Math.min(20, params.limit ?? 10));
  const openRows = await prisma.complaint.findMany({
    where: {
      status: { notIn: ["Resolved", "Closed", "Rejected", "Withdrawn"] },
      policyState: { isNot: null },
    },
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      ward: true,
      department: true,
      policyState: true,
    },
    take: 100,
  });

  const overdue: Array<Record<string, unknown>> = [];
  for (const row of openRows) {
    const ps = row.policyState;
    if (!ps) continue;
    const snap = computeSlaSnapshotFromState({
      complaintId: row.id,
      status: row.status,
      policyVersion: ps.policyVersion,
      originalSubmittedAt: ps.originalSubmittedAt,
      dueAt: ps.dueAt,
      demoTimeOffsetHours: ps.demoTimeOffsetHours,
      slaReminderSentAt: ps.slaReminderSentAt,
      escalationLevel: ps.escalationLevel,
      supervisorEscalationHours: ps.supervisorEscalationHours,
      seniorEscalationHours: ps.seniorEscalationHours,
      escalationTimerStartedAt: ps.escalationTimerStartedAt,
      lastEscalationTriggerKey: ps.lastEscalationTriggerKey,
      requiresHumanIntervention: ps.requiresHumanIntervention,
      sensitive: ps.sensitive,
      identityHiding: ps.identityHiding,
      needsHumanReview: ps.needsHumanReview,
    });
    if (!snap.isOverdue) continue;
    const protectedCase = isProtectedPolicy(ps);
    overdue.push({
      id: row.id,
      title: protectedCase ? "[Protected case]" : redactPiiForLlm(row.title).slice(0, 120),
      ward: protectedCase ? formatMaskedTalukaLocation(ps.taluka).ward : row.ward,
      department: row.department,
      priority: row.priority,
      overdueHours: Math.abs(snap.remainingHours),
      escalationLevel: snap.escalationLevel,
      masked: protectedCase,
    });
  }

  overdue.sort((a, b) => Number(b.overdueHours) - Number(a.overdueHours));
  const sliced = overdue.slice(0, safeLimit);

  const card: OfficerToolResultCard = {
    toolName: "listOverdueCases",
    allowed: true,
    masked: sliced.some((c) => Boolean(c.masked)),
    summary: `Found ${sliced.length} overdue open case(s) (of ${overdue.length} total overdue).`,
    data: { count: sliced.length, totalOverdue: overdue.length },
  };
  await logAssistantToolAudit({
    action: "ASSISTANT_TOOL_LIST_OVERDUE_CASES",
    model: params.model,
    traceId: params.traceId,
    allowed: true,
    reasoning: card.summary,
    metadata: { count: sliced.length },
  });
  return { card, cases: sliced };
}

export async function runListDuplicateSuggestionsTool(params: {
  complaintId?: string;
  status?: "SUGGESTED" | "CONFIRMED" | "DISMISSED";
  limit?: number;
  traceId: string;
  model: string | null;
}): Promise<{ card: OfficerToolResultCard; suggestions: Array<Record<string, unknown>> }> {
  const prisma = getPrisma();
  const safeLimit = Math.max(1, Math.min(20, params.limit ?? 10));
  const rows = await prisma.duplicateSuggestion.findMany({
    where: {
      ...(params.status ? { status: params.status } : {}),
      ...(params.complaintId
        ? {
            OR: [
              { complaintId: { equals: params.complaintId, mode: "insensitive" } },
              { candidateComplaintId: { equals: params.complaintId, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: safeLimit,
    include: {
      complaint: {
        select: {
          id: true,
          title: true,
          policyState: { select: { sensitive: true, identityHiding: true, autoResolutionAllowed: true } },
        },
      },
      candidateComplaint: {
        select: {
          id: true,
          title: true,
          policyState: { select: { sensitive: true, identityHiding: true, autoResolutionAllowed: true } },
        },
      },
    },
  });

  const suggestions = rows.map((r) => {
    const protectedPair =
      isProtectedPolicy(r.complaint.policyState) ||
      isProtectedPolicy(r.candidateComplaint.policyState);
    return {
      suggestionId: r.id,
      complaintId: r.complaintId,
      candidateComplaintId: r.candidateComplaintId,
      similarityPercent: Math.round(r.similarityScore * 100),
      status: r.status,
      incidentId: r.incidentId,
      masked: protectedPair,
      titleA: protectedPair ? "[Protected case]" : redactPiiForLlm(r.complaint.title).slice(0, 100),
      titleB: protectedPair
        ? "[Protected case]"
        : redactPiiForLlm(r.candidateComplaint.title).slice(0, 100),
    };
  });

  const card: OfficerToolResultCard = {
    toolName: "listDuplicateSuggestions",
    allowed: true,
    masked: suggestions.some((s) => Boolean(s.masked)),
    summary: `Listed ${suggestions.length} duplicate suggestion(s).`,
    data: { count: suggestions.length },
  };
  await logAssistantToolAudit({
    complaintId: params.complaintId ?? null,
    action: "ASSISTANT_TOOL_LIST_DUPLICATES",
    model: params.model,
    traceId: params.traceId,
    allowed: true,
    reasoning: card.summary,
    metadata: { count: suggestions.length },
  });
  return { card, suggestions };
}

export function createPendingActionCard(params: {
  toolName: OfficerActionToolName;
  args: Record<string, unknown>;
  label: string;
  sensitive?: boolean;
}): OfficerPendingAction {
  return {
    actionId: `act-${crypto.randomUUID().slice(0, 10)}`,
    toolName: params.toolName,
    label: params.label.slice(0, 240),
    args: params.args,
    sensitive: Boolean(params.sensitive),
    status: "pending",
  };
}

/**
 * Executes ONLY officer-confirmed allowlisted operational actions.
 * Never closes, rejects, merges, deletes, or reassigns complaints.
 */
export async function executeConfirmedOfficerAction(params: {
  toolName: OfficerActionToolName;
  args: Record<string, unknown>;
  actor: string;
  traceId?: string;
}): Promise<{
  allowed: boolean;
  summary: string;
  data: Record<string, unknown>;
  traceId: string;
}> {
  const traceId = params.traceId?.trim() || crypto.randomUUID();

  if (params.toolName === "sendMockWebhook") {
    const complaintId = String(params.args.complaintId ?? "");
    const eventType = params.args.eventType as
      | "DEPARTMENT_ASSIGNED"
      | "SLA_REMINDER"
      | "SLA_ESCALATION";
    const outcome = await executeSendMockWebhookTool({
      complaintId,
      eventType,
      traceId,
      model: null,
    });
    return { allowed: outcome.allowed, summary: outcome.summary, data: outcome.data, traceId };
  }

  if (params.toolName === "escalate") {
    const complaintId = String(params.args.complaintId ?? "");
    const reason =
      typeof params.args.reason === "string" ? params.args.reason : undefined;
    const outcome = await executeEscalateTool({
      complaintId,
      traceId,
      model: null,
      reason,
    });
    return { allowed: outcome.allowed, summary: outcome.summary, data: outcome.data, traceId };
  }

  if (params.toolName === "runSlaSweep") {
    const res = await runProactiveSlaSweep({ actor: params.actor });
    const summary = `SLA sweep checked ${res.scanned} open case(s): ${res.remindersTriggered} reminder(s), ${res.escalationsTriggered} escalation(s), ${res.skippedProtected} protected.`;
    await logAssistantToolAudit({
      action: "ASSISTANT_CONFIRMED_RUN_SLA_SWEEP",
      model: null,
      traceId,
      allowed: true,
      reasoning: summary,
      metadata: {
        actor: params.actor,
        scanned: res.scanned,
        remindersTriggered: res.remindersTriggered,
        escalationsTriggered: res.escalationsTriggered,
      },
    });
    return {
      allowed: true,
      summary,
      data: {
        scanned: res.scanned,
        remindersTriggered: res.remindersTriggered,
        escalationsTriggered: res.escalationsTriggered,
        skippedProtected: res.skippedProtected,
      },
      traceId,
    };
  }

  throw new Error("Unsupported officer action tool.");
}
