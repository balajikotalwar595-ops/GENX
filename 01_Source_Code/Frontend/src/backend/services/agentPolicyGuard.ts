import crypto from "node:crypto";
import { emitLangfuseSpan } from "@/backend/observability/langfuse";
import { getPrisma } from "@/backend/database/prisma";
import {
  dispatchOptionalLiveWebhook,
  emitCitizenAndOutboxNotifications,
} from "@/backend/services/notificationOutboxService";
import type { Prisma } from "@/generated/prisma/client";

const AI_ACTOR = "AI_SYSTEM";
const REMINDER_THRESHOLD_HOURS = 24;

export interface SlaStatusSnapshot {
  complaintId: string;
  policyVersion: string | null;
  originalSubmittedAt: string;
  dueAt: string;
  demoTimeOffsetHours: number;
  effectiveNow: string;
  remainingHours: number;
  isOverdue: boolean;
  reminderDue: boolean;
  reminderAlreadySent: boolean;
  escalationLevel: number;
  escalationDue: boolean;
  triggerKey: string | null;
  requiresHumanIntervention: boolean;
  sensitive: boolean;
  identityHiding: boolean;
  needsHumanReview: boolean;
}

export interface ToolActionOutcome {
  toolName: "assignDepartment" | "sendMockWebhook" | "checkSla" | "escalate";
  allowed: boolean;
  blockedReason: string | null;
  summary: string;
  data: Record<string, unknown>;
}

async function logToolAudit(params: {
  complaintId: string;
  toolName: string;
  allowed: boolean;
  model: string | null;
  policyVersion: string | null;
  traceId: string;
  reasoning: string;
  metadata?: Record<string, unknown>;
}) {
  const prisma = getPrisma();
  await prisma.aiAuditLog.create({
    data: {
      complaintId: params.complaintId,
      actor: AI_ACTOR,
      action: `AGENT_TOOL_${params.toolName.toUpperCase()}`,
      model: params.model,
      confidence: params.allowed ? 1 : 0,
      reasoning: params.reasoning,
      policyVersion: params.policyVersion,
      traceId: params.traceId,
      metadataJson: {
        allowed: params.allowed,
        ...(params.metadata ?? {}),
      } as Prisma.InputJsonValue,
    },
  });

  void emitLangfuseSpan({
    traceId: params.traceId,
    name: `agent.tool.${params.toolName}`,
    type: "tool",
    startTimeMs: Date.now(),
    model: params.model,
    sensitive: Boolean(params.metadata?.sensitive),
    level: params.allowed ? "DEFAULT" : "WARNING",
    output: { allowed: params.allowed, reasoning: params.reasoning },
    metadata: {
      complaintId: params.complaintId,
      policyVersion: params.policyVersion,
      allowed: params.allowed,
    },
  });
}

function isProtectedPolicy(ps: {
  sensitive: boolean;
  identityHiding: boolean;
  autoResolutionAllowed: boolean;
}): boolean {
  return ps.sensitive || ps.identityHiding || !ps.autoResolutionAllowed;
}

export function computeSlaSnapshotFromState(params: {
  complaintId: string;
  status: string;
  policyVersion: string | null;
  originalSubmittedAt: Date;
  dueAt: Date;
  demoTimeOffsetHours: number;
  slaReminderSentAt: Date | null;
  escalationLevel: number;
  supervisorEscalationHours: number;
  seniorEscalationHours: number;
  escalationTimerStartedAt: Date | null;
  lastEscalationTriggerKey: string | null;
  requiresHumanIntervention: boolean;
  sensitive: boolean;
  identityHiding: boolean;
  needsHumanReview: boolean;
  now?: Date;
}): SlaStatusSnapshot {
  const realNow = params.now ?? new Date();
  const effectiveNow = new Date(
    realNow.getTime() + params.demoTimeOffsetHours * 3600_000,
  );
  const isClosed =
    params.status === "Resolved" ||
    params.status === "Closed" ||
    params.status === "Rejected" ||
    params.status === "Withdrawn";

  const remainingMs = params.dueAt.getTime() - effectiveNow.getTime();
  const remainingHours = isClosed ? 0 : Math.round((remainingMs / 3600_000) * 10) / 10;
  const isOverdue = !isClosed && remainingMs < 0;
  const reminderDue =
    !isClosed &&
    !isOverdue &&
    remainingHours <= REMINDER_THRESHOLD_HOURS &&
    !params.slaReminderSentAt;

  let escalationDue = false;
  let triggerKey: string | null = null;
  if (isOverdue) {
    if (params.escalationLevel === 0) {
      triggerKey = `OVERDUE_L1:${params.dueAt.toISOString()}`;
      escalationDue = params.lastEscalationTriggerKey !== triggerKey;
    } else if (params.escalationLevel === 1) {
      const overdueHours = Math.abs(remainingHours);
      if (overdueHours >= params.supervisorEscalationHours) {
        triggerKey = `OVERDUE_L2:${params.dueAt.toISOString()}`;
        escalationDue = params.lastEscalationTriggerKey !== triggerKey;
      }
    } else if (params.escalationLevel >= 2 && !params.requiresHumanIntervention) {
      triggerKey = `TOP_LEVEL_INTERVENTION:${params.dueAt.toISOString()}`;
      escalationDue = params.lastEscalationTriggerKey !== triggerKey;
    }
  }

  return {
    complaintId: params.complaintId,
    policyVersion: params.policyVersion,
    originalSubmittedAt: params.originalSubmittedAt.toISOString(),
    dueAt: params.dueAt.toISOString(),
    demoTimeOffsetHours: params.demoTimeOffsetHours,
    effectiveNow: effectiveNow.toISOString(),
    remainingHours,
    isOverdue,
    reminderDue,
    reminderAlreadySent: Boolean(params.slaReminderSentAt),
    escalationLevel: params.escalationLevel,
    escalationDue,
    triggerKey,
    requiresHumanIntervention: params.requiresHumanIntervention,
    sensitive: params.sensitive,
    identityHiding: params.identityHiding,
    needsHumanReview: params.needsHumanReview,
  };
}

/**
 * Policy-guarded tool: assigns ONLY the canonical department resolved from the
 * active PolicyVersion (category + optional local rule). LLM cannot invent a department.
 * Blocked on sensitive / identity-hiding / autoResolutionAllowed=false cases.
 */
export async function executeAssignDepartmentTool(params: {
  complaintId: string;
  traceId: string;
  model: string | null;
}): Promise<ToolActionOutcome> {
  const prisma = getPrisma();
  const ps = await prisma.complaintPolicyState.findUnique({
    where: { complaintId: params.complaintId },
  });

  if (!ps) {
    const outcome: ToolActionOutcome = {
      toolName: "assignDepartment",
      allowed: false,
      blockedReason: "NO_POLICY_STATE",
      summary: "Blocked: no active policy state exists for this complaint.",
      data: { humanReviewOnly: true },
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "assignDepartment",
      allowed: false,
      model: params.model,
      policyVersion: null,
      traceId: params.traceId,
      reasoning: outcome.summary,
    });
    return outcome;
  }

  if (isProtectedPolicy(ps)) {
    const outcome: ToolActionOutcome = {
      toolName: "assignDepartment",
      allowed: false,
      blockedReason: "PROTECTED_CASE_HUMAN_REVIEW_ONLY",
      summary:
        "Blocked by policy: sensitive/identity-protected case requires direct human review and cannot be auto-assigned.",
      data: {
        humanReviewOnly: true,
        sensitive: ps.sensitive,
        identityHiding: ps.identityHiding,
        autoResolutionAllowed: ps.autoResolutionAllowed,
        emailStatus: "SKIPPED_POLICY",
      },
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "assignDepartment",
      allowed: false,
      model: params.model,
      policyVersion: ps.policyVersion,
      traceId: params.traceId,
      reasoning: outcome.summary,
      metadata: outcome.data,
    });
    return outcome;
  }

  if (ps.categoryId === "UNSPECIFIED" || ps.departmentId === "UNASSIGNED") {
    const outcome: ToolActionOutcome = {
      toolName: "assignDepartment",
      allowed: false,
      blockedReason: "UNCLEAR_CATEGORY_OR_DEPARTMENT",
      summary: "Blocked by policy: category/department is unclear; human triage must assign it.",
      data: { humanReviewOnly: true, categoryId: ps.categoryId },
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "assignDepartment",
      allowed: false,
      model: params.model,
      policyVersion: ps.policyVersion,
      traceId: params.traceId,
      reasoning: outcome.summary,
      metadata: outcome.data,
    });
    return outcome;
  }

  // Re-resolve canonically from active policy tables (ignore any LLM suggestion of department IDs).
  const [cat, rule] = await Promise.all([
    prisma.policyCategory.findUnique({
      where: {
        policyVersion_categoryId: {
          policyVersion: ps.policyVersion,
          categoryId: ps.categoryId,
        },
      },
      include: { department: true },
    }),
    ps.taluka !== "UNCLEAR"
      ? prisma.policyLocalRule.findUnique({
          where: {
            policyVersion_categoryId_taluka: {
              policyVersion: ps.policyVersion,
              categoryId: ps.categoryId,
              taluka: ps.taluka,
            },
          },
          include: { department: true },
        })
      : Promise.resolve(null),
  ]);

  if (!cat) {
    const outcome: ToolActionOutcome = {
      toolName: "assignDepartment",
      allowed: false,
      blockedReason: "CATEGORY_NOT_IN_POLICY",
      summary: `Blocked: category ${ps.categoryId} not found in policy ${ps.policyVersion}.`,
      data: { humanReviewOnly: true },
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "assignDepartment",
      allowed: false,
      model: params.model,
      policyVersion: ps.policyVersion,
      traceId: params.traceId,
      reasoning: outcome.summary,
    });
    return outcome;
  }

  const departmentId = rule ? rule.departmentId : cat.responsibleDepartmentId;
  const departmentName = rule ? rule.department.departmentName : cat.department.departmentName;
  const assignee = rule ? `${departmentName} - Duty Officer (Demo)` : cat.defaultAssignee;

  await prisma.$transaction([
    prisma.complaint.update({
      where: { id: params.complaintId },
      data: { department: departmentName },
    }),
    prisma.complaintPolicyState.update({
      where: { complaintId: params.complaintId },
      data: {
        departmentId,
        departmentName,
        assignee,
        lastEvaluatedAt: new Date(),
      },
    }),
  ]);

  const outcome: ToolActionOutcome = {
    toolName: "assignDepartment",
    allowed: true,
    blockedReason: null,
    summary: `Assigned canonical department ${departmentName} (${departmentId}) via ${ps.policyVersion}${rule ? " local rule" : " master default"}.`,
    data: { departmentId, departmentName, assignee, usedLocalRule: Boolean(rule) },
  };
  const owner = await prisma.complaint.findUnique({
    where: { id: params.complaintId },
    select: { status: true, submittedByUid: true, submittedByEmail: true },
  });
  const notifyRes = await emitCitizenAndOutboxNotifications({
    complaintId: params.complaintId,
    recipientUid: owner?.submittedByUid,
    recipientEmail: owner?.submittedByEmail,
    type: "ASSIGNED",
    title: `Assigned to ${departmentName}`,
    message: `Your complaint ${params.complaintId} has been assigned to ${departmentName} (${assignee}).`,
    department: departmentName,
    status: owner?.status ?? "In Progress",
    sensitive: false,
    traceId: params.traceId,
  });
  outcome.data.emailStatus = notifyRes.emailStatus;
  if (notifyRes.emailMessageId) outcome.data.emailMessageId = notifyRes.emailMessageId;
  if (notifyRes.emailError) outcome.data.emailError = notifyRes.emailError;
  await logToolAudit({
    complaintId: params.complaintId,
    toolName: "assignDepartment",
    allowed: true,
    model: params.model,
    policyVersion: ps.policyVersion,
    traceId: params.traceId,
    reasoning: outcome.summary,
    metadata: outcome.data,
  });
  return outcome;
}

/**
 * Policy-guarded tool: records a mock webhook delivery in MockWebhookDelivery (no real HTTP).
 * Sensitive / protected cases are blocked from mock external dispatch (SKIPPED_POLICY).
 */
export async function executeSendMockWebhookTool(params: {
  complaintId: string;
  eventType: "DEPARTMENT_ASSIGNED" | "SLA_REMINDER" | "SLA_ESCALATION";
  traceId: string;
  model: string | null;
}): Promise<ToolActionOutcome> {
  const prisma = getPrisma();
  const [complaint, ps] = await Promise.all([
    prisma.complaint.findUnique({
      where: { id: params.complaintId },
      select: { id: true, ticketCode: true, category: true, priority: true, status: true },
    }),
    prisma.complaintPolicyState.findUnique({
      where: { complaintId: params.complaintId },
    }),
  ]);

  if (!complaint || !ps) {
    const outcome: ToolActionOutcome = {
      toolName: "sendMockWebhook",
      allowed: false,
      blockedReason: "MISSING_COMPLAINT_OR_POLICY",
      summary: "Blocked: complaint or policy state not found.",
      data: {},
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "sendMockWebhook",
      allowed: false,
      model: params.model,
      policyVersion: ps?.policyVersion ?? null,
      traceId: params.traceId,
      reasoning: outcome.summary,
    });
    return outcome;
  }

  const dept = await prisma.policyDepartment.findUnique({
    where: {
      policyVersion_departmentId: {
        policyVersion: ps.policyVersion,
        departmentId: ps.departmentId,
      },
    },
    select: { mockWebhookId: true, departmentName: true },
  });
  const mockWebhookId = dept?.mockWebhookId ?? `MOCK-WEBHOOK-${ps.departmentId}`;

  if (isProtectedPolicy(ps)) {
    await prisma.mockWebhookDelivery.create({
      data: {
        complaintId: complaint.id,
        departmentId: ps.departmentId,
        departmentName: ps.departmentName,
        mockWebhookId,
        eventType: params.eventType,
        status: "SKIPPED_POLICY",
        traceId: params.traceId,
        payloadJson: {
          ticketCode: complaint.ticketCode,
          reason: "Protected/sensitive case blocked from external webhook dispatch.",
          piiIncluded: false,
        },
      },
    });
    await dispatchOptionalLiveWebhook({
      complaintId: complaint.id,
      eventType: params.eventType,
      mockWebhookId,
      departmentName: ps.departmentName,
      payload: { complaintId: complaint.id, eventType: params.eventType, piiIncluded: false },
      sensitive: true,
      traceId: params.traceId,
    });
    const outcome: ToolActionOutcome = {
      toolName: "sendMockWebhook",
      allowed: false,
      blockedReason: "PROTECTED_CASE_HUMAN_REVIEW_ONLY",
      summary:
        "Blocked by policy: sensitive/protected case recorded as SKIPPED_POLICY with zero PII.",
      data: { mockWebhookId, status: "SKIPPED_POLICY", eventType: params.eventType },
    };
    await logToolAudit({
      complaintId: complaint.id,
      toolName: "sendMockWebhook",
      allowed: false,
      model: params.model,
      policyVersion: ps.policyVersion,
      traceId: params.traceId,
      reasoning: outcome.summary,
      metadata: outcome.data,
    });
    return outcome;
  }

  const payload = {
    mockOnly: true,
    ticketCode: complaint.ticketCode,
    complaintId: complaint.id,
    eventType: params.eventType,
    policyVersion: ps.policyVersion,
    categoryId: ps.categoryId,
    departmentId: ps.departmentId,
    priority: complaint.priority,
    status: complaint.status,
    dueAt: ps.dueAt.toISOString(),
    escalationLevel: ps.escalationLevel,
    piiIncluded: false,
  };

  const delivery = await prisma.mockWebhookDelivery.create({
    data: {
      complaintId: complaint.id,
      departmentId: ps.departmentId,
      departmentName: ps.departmentName,
      mockWebhookId,
      eventType: params.eventType,
      status: "MOCK_SENT",
      traceId: params.traceId,
      payloadJson: payload,
    },
  });

  const liveResult = await dispatchOptionalLiveWebhook({
    complaintId: complaint.id,
    eventType: params.eventType,
    mockWebhookId,
    departmentName: ps.departmentName,
    payload,
    sensitive: false,
    traceId: params.traceId,
  });

  const outcome: ToolActionOutcome = {
    toolName: "sendMockWebhook",
    allowed: true,
    blockedReason: null,
    summary:
      liveResult.status === "LIVE_SENT"
        ? `Mock + live webhook (${mockWebhookId}) delivered for ${params.eventType} with non-PII payload.`
        : `Mock webhook (${mockWebhookId}) recorded for ${params.eventType} (${liveResult.status}) with non-PII payload.`,
    data: {
      deliveryId: delivery.id,
      mockWebhookId,
      status: liveResult.status,
      externalUrl: liveResult.externalUrl,
      eventType: params.eventType,
    },
  };
  await logToolAudit({
    complaintId: complaint.id,
    toolName: "sendMockWebhook",
    allowed: true,
    model: params.model,
    policyVersion: ps.policyVersion,
    traceId: params.traceId,
    reasoning: outcome.summary,
    metadata: outcome.data,
  });
  return outcome;
}

/**
 * Policy-guarded read-only tool: checks SLA deadline using originalSubmittedAt + slaDays
 * and demoTimeOffsetHours. Never alters original submission date or due date.
 */
export async function executeCheckSlaTool(params: {
  complaintId: string;
  traceId: string;
  model: string | null;
}): Promise<ToolActionOutcome> {
  const prisma = getPrisma();
  const [complaint, ps] = await Promise.all([
    prisma.complaint.findUnique({ where: { id: params.complaintId }, select: { status: true } }),
    prisma.complaintPolicyState.findUnique({ where: { complaintId: params.complaintId } }),
  ]);

  if (!complaint || !ps) {
    const outcome: ToolActionOutcome = {
      toolName: "checkSla",
      allowed: false,
      blockedReason: "MISSING_COMPLAINT_OR_POLICY",
      summary: "No policy state available for SLA evaluation.",
      data: {},
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "checkSla",
      allowed: false,
      model: params.model,
      policyVersion: null,
      traceId: params.traceId,
      reasoning: outcome.summary,
    });
    return outcome;
  }

  const snap = computeSlaSnapshotFromState({
    complaintId: params.complaintId,
    status: complaint.status,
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

  const outcome: ToolActionOutcome = {
    toolName: "checkSla",
    allowed: true,
    blockedReason: null,
    summary: snap.isOverdue
      ? `Overdue by ${Math.abs(snap.remainingHours)}h (level ${snap.escalationLevel}, demoOffset=${snap.demoTimeOffsetHours}h).`
      : `Due in ${snap.remainingHours}h (reminderDue=${snap.reminderDue}, demoOffset=${snap.demoTimeOffsetHours}h).`,
    data: { ...snap },
  };

  await logToolAudit({
    complaintId: params.complaintId,
    toolName: "checkSla",
    allowed: true,
    model: params.model,
    policyVersion: ps.policyVersion,
    traceId: params.traceId,
    reasoning: outcome.summary,
    metadata: outcome.data,
  });
  return outcome;
}

/**
 * Policy-guarded tool: idempotently advances escalation level by one step when overdue
 * (never resets overall age or older deadlines; sets requiresHumanIntervention=true at top level).
 */
export async function executeEscalateTool(params: {
  complaintId: string;
  traceId: string;
  model: string | null;
  reason?: string;
}): Promise<ToolActionOutcome> {
  const prisma = getPrisma();
  const [complaint, ps] = await Promise.all([
    prisma.complaint.findUnique({ where: { id: params.complaintId }, select: { status: true } }),
    prisma.complaintPolicyState.findUnique({ where: { complaintId: params.complaintId } }),
  ]);

  if (!complaint || !ps) {
    const outcome: ToolActionOutcome = {
      toolName: "escalate",
      allowed: false,
      blockedReason: "MISSING_COMPLAINT_OR_POLICY",
      summary: "Blocked: complaint or policy state not found.",
      data: {},
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "escalate",
      allowed: false,
      model: params.model,
      policyVersion: null,
      traceId: params.traceId,
      reasoning: outcome.summary,
    });
    return outcome;
  }

  const snap = computeSlaSnapshotFromState({
    complaintId: params.complaintId,
    status: complaint.status,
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

  if (!snap.isOverdue || !snap.escalationDue || !snap.triggerKey) {
    const blockedReason = !snap.isOverdue
      ? "NOT_OVERDUE"
      : "TRIGGER_ALREADY_PROCESSED_OR_WAIT_WINDOW";
    const outcome: ToolActionOutcome = {
      toolName: "escalate",
      allowed: false,
      blockedReason,
      summary: !snap.isOverdue
        ? `Escalation skipped: ${snap.remainingHours}h remaining before deadline.`
        : "Escalation skipped: this deadline trigger was already counted (idempotent).",
      data: {
        escalationLevel: ps.escalationLevel,
        requiresHumanIntervention: ps.requiresHumanIntervention,
        lastEscalationTriggerKey: ps.lastEscalationTriggerKey,
      },
    };
    await logToolAudit({
      complaintId: params.complaintId,
      toolName: "escalate",
      allowed: false,
      model: params.model,
      policyVersion: ps.policyVersion,
      traceId: params.traceId,
      reasoning: outcome.summary,
      metadata: outcome.data,
    });
    return outcome;
  }

  const nextLevel = Math.min(ps.escalationLevel + 1, 2);
  const topLevelHit = ps.escalationLevel >= 2 || nextLevel >= 2;
  const escalationReason =
    params.reason?.trim().slice(0, 240) ||
    `Deadline missed (${Math.abs(snap.remainingHours)}h overdue at demoOffset=${ps.demoTimeOffsetHours}h); escalated from L${ps.escalationLevel} to L${nextLevel}${topLevelHit ? " (flagged for human intervention)" : ""}.`;
  const effectiveNow = new Date(Date.now() + ps.demoTimeOffsetHours * 3600_000);

  await prisma.$transaction([
    prisma.complaintPolicyState.update({
      where: { complaintId: params.complaintId },
      data: {
        escalationLevel: nextLevel,
        requiresHumanIntervention: topLevelHit ? true : ps.requiresHumanIntervention,
        escalationTimerStartedAt: effectiveNow,
        lastEscalationTriggerKey: snap.triggerKey,
        needsHumanReview: topLevelHit ? true : ps.needsHumanReview,
        lastEvaluatedAt: new Date(),
      },
    }),
    prisma.complaintPolicyDecision.create({
      data: {
        complaintId: params.complaintId,
        policyVersion: ps.policyVersion,
        previousPolicyVersion: ps.policyVersion,
        triggerEvent: "DEADLINE_MISSED",
        departmentId: ps.departmentId,
        departmentName: ps.departmentName,
        assignee: ps.assignee,
        slaDays: ps.slaDays,
        dueAt: ps.dueAt,
        previousDueAt: ps.dueAt,
        needsHumanReview: topLevelHit ? true : ps.needsHumanReview,
        sensitive: ps.sensitive,
        identityHiding: ps.identityHiding,
        autoResolutionAllowed: ps.autoResolutionAllowed,
        escalationLevel: nextLevel,
        previousEscalationLevel: ps.escalationLevel,
        supervisorEscalationHours: ps.supervisorEscalationHours,
        seniorEscalationHours: ps.seniorEscalationHours,
        evidenceMode: ps.evidenceMode,
        requiredFields: ps.requiredFields,
        missingOrInvalidFields: ps.missingOrInvalidFields,
        reason: escalationReason,
      },
    }),
  ]);

  const outcome: ToolActionOutcome = {
    toolName: "escalate",
    allowed: true,
    blockedReason: null,
    summary: escalationReason,
    data: {
      previousEscalationLevel: ps.escalationLevel,
      escalationLevel: nextLevel,
      requiresHumanIntervention: topLevelHit,
      triggerKey: snap.triggerKey,
    },
  };
  const owner = await prisma.complaint.findUnique({
    where: { id: params.complaintId },
    select: { status: true, department: true, submittedByUid: true, submittedByEmail: true },
  });
  const notifyRes = await emitCitizenAndOutboxNotifications({
    complaintId: params.complaintId,
    recipientUid: owner?.submittedByUid,
    recipientEmail: owner?.submittedByEmail,
    type: "ESCALATED",
    title: `SLA Escalation Alert (${params.complaintId})`,
    message: escalationReason,
    department: owner?.department ?? ps.departmentName,
    status: owner?.status ?? "Pending",
    sensitive: isProtectedPolicy(ps),
    traceId: params.traceId,
  });
  outcome.data.emailStatus = notifyRes.emailStatus;
  if (notifyRes.emailMessageId) outcome.data.emailMessageId = notifyRes.emailMessageId;
  if (notifyRes.emailError) outcome.data.emailError = notifyRes.emailError;
  await logToolAudit({
    complaintId: params.complaintId,
    toolName: "escalate",
    allowed: true,
    model: params.model,
    policyVersion: ps.policyVersion,
    traceId: params.traceId,
    reasoning: outcome.summary,
    metadata: outcome.data,
  });
  return outcome;
}

/**
 * Demo time fast-forward control (never modifies originalSubmittedAt or dueAt).
 * Evaluates SLA reminder (<= 24h remaining) and idempotent overdue escalation.
 */
export async function applyDemoTimeFastForward(params: {
  complaintId: string;
  advanceHours: number;
  reset?: boolean;
}) {
  const prisma = getPrisma();
  const traceId = crypto.randomUUID();

  const [complaint, ps] = await Promise.all([
    prisma.complaint.findUnique({ where: { id: params.complaintId }, select: { id: true, status: true } }),
    prisma.complaintPolicyState.findUnique({ where: { complaintId: params.complaintId } }),
  ]);

  if (!complaint || !ps) {
    return null;
  }

  const nextOffset = params.reset
    ? 0
    : Math.max(0, Math.min(ps.demoTimeOffsetHours + params.advanceHours, 24 * 60));

  await prisma.complaintPolicyState.update({
    where: { complaintId: params.complaintId },
    data: {
      demoTimeOffsetHours: nextOffset,
      ...(params.reset
        ? {
            slaReminderSentAt: null,
            escalationLevel: 0,
            escalationTimerStartedAt: null,
            lastEscalationTriggerKey: null,
            requiresHumanIntervention: false,
          }
        : {}),
      lastEvaluatedAt: new Date(),
    },
  });

  const actions: ToolActionOutcome[] = [];
  const checkOutcome = await executeCheckSlaTool({
    complaintId: params.complaintId,
    traceId,
    model: null,
  });
  actions.push(checkOutcome);

  const snap = checkOutcome.data as unknown as SlaStatusSnapshot;
  if (!params.reset && snap.reminderDue) {
    // Atomic conditional update prevents duplicate reminders under concurrent requests.
    const claimed = await prisma.complaintPolicyState.updateMany({
      where: { complaintId: params.complaintId, slaReminderSentAt: null },
      data: { slaReminderSentAt: new Date() },
    });
    if (claimed.count === 1) {
      actions.push(
        await executeSendMockWebhookTool({
          complaintId: params.complaintId,
          eventType: "SLA_REMINDER",
          traceId,
          model: null,
        }),
      );
    }
  }

  if (!params.reset && snap.escalationDue) {
    const escOutcome = await executeEscalateTool({
      complaintId: params.complaintId,
      traceId,
      model: null,
    });
    actions.push(escOutcome);
    if (escOutcome.allowed) {
      actions.push(
        await executeSendMockWebhookTool({
          complaintId: params.complaintId,
          eventType: "SLA_ESCALATION",
          traceId,
          model: null,
        }),
      );
    }
  }

  return {
    traceId,
    demoOnly: true,
    demoTimeOffsetHours: nextOffset,
    actions,
  };
}
