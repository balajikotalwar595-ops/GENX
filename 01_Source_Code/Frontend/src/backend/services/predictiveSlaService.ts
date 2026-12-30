import crypto from "node:crypto";
import { getPgPool, getPrisma } from "@/backend/database/prisma";
import {
  executeCheckSlaTool,
  executeEscalateTool,
  executeSendMockWebhookTool,
  type SlaStatusSnapshot,
} from "@/backend/services/agentPolicyGuard";
import { emitCitizenAndOutboxNotifications } from "@/backend/services/notificationOutboxService";

export type BreachRiskLevel = "LOW" | "MEDIUM" | "HIGH";

export interface HistoricalSlaMetric {
  key: string;
  label: string;
  departmentName?: string;
  totalCases: number;
  resolvedCases: number;
  avgTurnaroundDays: number;
  avgConfiguredSlaDays: number;
  breachCount: number;
  breachRatePercent: number;
}

export interface ChronicHotspotItem {
  taluka: string;
  categoryId: string;
  category: string;
  historyCount: number;
  openCount: number;
  totalCount: number;
  historicalBreachRatePercent: number;
}

export interface OpenCaseRiskItem {
  complaintId: string;
  title: string;
  department: string;
  categoryId: string;
  taluka: string;
  remainingHours: number;
  isOverdue: boolean;
  historicalBreachRatePercent: number;
  riskScore: number;
  riskLevel: BreachRiskLevel;
  riskReason: string;
}

export interface PredictiveSlaInsights {
  historySummary: {
    totalHistoryRows: number;
    resolvedRows: number;
    overallAvgTurnaroundDays: number;
    overallAvgConfiguredSlaDays: number;
    overallBreachRatePercent: number;
  };
  departmentMetrics: HistoricalSlaMetric[];
  categoryMetrics: HistoricalSlaMetric[];
  chronicHotspots: ChronicHotspotItem[];
  openCaseRisks: OpenCaseRiskItem[];
  computedAt: string;
}

function round1(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

export async function getPredictiveSlaInsights(): Promise<PredictiveSlaInsights> {
  const pool = getPgPool();

  const [summaryRes, deptRes, catRes, hotspotRes, openRes] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*)::int AS "totalRows",
        COUNT(*) FILTER (WHERE "resolutionDate" IS NOT NULL)::int AS "resolvedRows",
        AVG(("resolutionDate" - "submissionDate")::float8) FILTER (WHERE "resolutionDate" IS NOT NULL) AS "avgActual",
        AVG("slaDays"::float8) AS "avgSla",
        COUNT(*) FILTER (
          WHERE "resolutionDate" IS NOT NULL AND ("resolutionDate" - "submissionDate") > "slaDays"
        )::int AS "breachCount"
      FROM "GrievanceHistory"
    `),
    pool.query(`
      SELECT
        h."departmentId",
        COALESCE(pd."departmentName", h."departmentId") AS "departmentName",
        COUNT(*)::int AS "totalCases",
        COUNT(*) FILTER (WHERE h."resolutionDate" IS NOT NULL)::int AS "resolvedCases",
        AVG((h."resolutionDate" - h."submissionDate")::float8) FILTER (WHERE h."resolutionDate" IS NOT NULL) AS "avgActual",
        AVG(h."slaDays"::float8) AS "avgSla",
        COUNT(*) FILTER (
          WHERE h."resolutionDate" IS NOT NULL AND (h."resolutionDate" - h."submissionDate") > h."slaDays"
        )::int AS "breachCount"
      FROM "GrievanceHistory" h
      LEFT JOIN "PolicyVersion" pv ON pv."isActive" = true
      LEFT JOIN "PolicyDepartment" pd
        ON pd."policyVersion" = pv."version" AND pd."departmentId" = h."departmentId"
      GROUP BY h."departmentId", pd."departmentName"
      ORDER BY "breachCount" DESC, "totalCases" DESC
    `),
    pool.query(`
      SELECT
        h."categoryId",
        h."category",
        COUNT(*)::int AS "totalCases",
        COUNT(*) FILTER (WHERE h."resolutionDate" IS NOT NULL)::int AS "resolvedCases",
        AVG((h."resolutionDate" - h."submissionDate")::float8) FILTER (WHERE h."resolutionDate" IS NOT NULL) AS "avgActual",
        AVG(h."slaDays"::float8) AS "avgSla",
        COUNT(*) FILTER (
          WHERE h."resolutionDate" IS NOT NULL AND (h."resolutionDate" - h."submissionDate") > h."slaDays"
        )::int AS "breachCount"
      FROM "GrievanceHistory" h
      GROUP BY h."categoryId", h."category"
      ORDER BY "breachCount" DESC, "totalCases" DESC
    `),
    pool.query(`
      WITH hist AS (
        SELECT
          "broadLocationTaluka" AS "taluka",
          "categoryId",
          "category",
          COUNT(*)::int AS "historyCount",
          COUNT(*) FILTER (
            WHERE "resolutionDate" IS NOT NULL AND ("resolutionDate" - "submissionDate") > "slaDays"
          )::int AS "breachCount",
          COUNT(*) FILTER (WHERE "resolutionDate" IS NOT NULL)::int AS "resolvedCount"
        FROM "GrievanceHistory"
        GROUP BY "broadLocationTaluka", "categoryId", "category"
      ),
      open_cases AS (
        SELECT
          ps."taluka",
          ps."categoryId",
          c."category",
          COUNT(*)::int AS "openCount"
        FROM "ComplaintPolicyState" ps
        INNER JOIN "Complaint" c ON c."id" = ps."complaintId"
        WHERE c."status" NOT IN ('Resolved', 'Closed', 'Rejected', 'Withdrawn')
          AND ps."taluka" <> 'UNCLEAR'
          AND ps."categoryId" <> 'UNSPECIFIED'
        GROUP BY ps."taluka", ps."categoryId", c."category"
      )
      SELECT
        COALESCE(h."taluka", o."taluka") AS "taluka",
        COALESCE(h."categoryId", o."categoryId") AS "categoryId",
        COALESCE(h."category", o."category") AS "category",
        COALESCE(h."historyCount", 0)::int AS "historyCount",
        COALESCE(o."openCount", 0)::int AS "openCount",
        (COALESCE(h."historyCount", 0) + COALESCE(o."openCount", 0))::int AS "totalCount",
        COALESCE(h."breachCount", 0)::int AS "breachCount",
        COALESCE(h."resolvedCount", 0)::int AS "resolvedCount"
      FROM hist h
      FULL OUTER JOIN open_cases o
        ON LOWER(h."taluka") = LOWER(o."taluka") AND h."categoryId" = o."categoryId"
      WHERE (COALESCE(h."historyCount", 0) + COALESCE(o."openCount", 0)) >= 3
      ORDER BY (COALESCE(o."openCount", 0) * 10 + COALESCE(h."historyCount", 0)) DESC
      LIMIT 15
    `),
    pool.query(`
      SELECT
        c."id" AS "complaintId",
        c."title",
        c."department",
        c."status",
        ps."departmentId",
        ps."categoryId",
        ps."taluka",
        ps."dueAt",
        ps."demoTimeOffsetHours"
      FROM "Complaint" c
      LEFT JOIN "ComplaintPolicyState" ps ON ps."complaintId" = c."id"
      WHERE c."status" NOT IN ('Resolved', 'Closed', 'Rejected')
      ORDER BY c."createdAt" ASC
      LIMIT 100
    `),
  ]);

  const s = summaryRes.rows[0] ?? {};
  const totalHistoryRows = Number(s.totalRows ?? 0);
  const resolvedRows = Number(s.resolvedRows ?? 0);
  const totalBreaches = Number(s.breachCount ?? 0);

  const departmentMetrics: HistoricalSlaMetric[] = deptRes.rows.map((r) => {
    const resolved = Number(r.resolvedCases ?? 0);
    const breaches = Number(r.breachCount ?? 0);
    return {
      key: String(r.departmentId),
      label: String(r.departmentName),
      departmentName: String(r.departmentName),
      totalCases: Number(r.totalCases ?? 0),
      resolvedCases: resolved,
      avgTurnaroundDays: round1(r.avgActual),
      avgConfiguredSlaDays: round1(r.avgSla),
      breachCount: breaches,
      breachRatePercent: resolved > 0 ? round1((breaches / resolved) * 100) : 0,
    };
  });

  const deptBreachMap = new Map<string, number>();
  for (const m of departmentMetrics) {
    deptBreachMap.set(m.key, m.breachRatePercent);
  }

  const categoryMetrics: HistoricalSlaMetric[] = catRes.rows.map((r) => {
    const resolved = Number(r.resolvedCases ?? 0);
    const breaches = Number(r.breachCount ?? 0);
    return {
      key: String(r.categoryId),
      label: `${r.categoryId} · ${r.category}`,
      totalCases: Number(r.totalCases ?? 0),
      resolvedCases: resolved,
      avgTurnaroundDays: round1(r.avgActual),
      avgConfiguredSlaDays: round1(r.avgSla),
      breachCount: breaches,
      breachRatePercent: resolved > 0 ? round1((breaches / resolved) * 100) : 0,
    };
  });

  const chronicHotspots: ChronicHotspotItem[] = hotspotRes.rows.map((r) => {
    const resolved = Number(r.resolvedCount ?? 0);
    const breaches = Number(r.breachCount ?? 0);
    return {
      taluka: String(r.taluka),
      categoryId: String(r.categoryId),
      category: String(r.category),
      historyCount: Number(r.historyCount ?? 0),
      openCount: Number(r.openCount ?? 0),
      totalCount: Number(r.totalCount ?? 0),
      historicalBreachRatePercent: resolved > 0 ? round1((breaches / resolved) * 100) : 0,
    };
  });

  const nowMs = Date.now();
  const openCaseRisks: OpenCaseRiskItem[] = openRes.rows
    .map((r) => {
      const offsetHours = Number(r.demoTimeOffsetHours ?? 0);
      const effectiveNowMs = nowMs + offsetHours * 3600_000;
      const dueMs = r.dueAt ? new Date(r.dueAt).getTime() : effectiveNowMs + 96 * 3600_000;
      const remainingHours = round1((dueMs - effectiveNowMs) / 3600_000);
      const isOverdue = remainingHours < 0;
      const histRate = deptBreachMap.get(String(r.departmentId ?? "")) ?? 0;

      // Combined risk score (0–100): deadline urgency (up to 70) + historical breach rate (up to 30).
      let timeScore = 10;
      if (isOverdue) timeScore = 70;
      else if (remainingHours <= 12) timeScore = 60;
      else if (remainingHours <= 24) timeScore = 48;
      else if (remainingHours <= 48) timeScore = 30;
      else if (remainingHours <= 72) timeScore = 18;

      const histScore = Math.min(30, Math.round(histRate * 0.35));
      const riskScore = Math.min(100, timeScore + histScore);
      const riskLevel: BreachRiskLevel =
        riskScore >= 65 ? "HIGH" : riskScore >= 38 ? "MEDIUM" : "LOW";

      const riskReason = isOverdue
        ? `Overdue by ${Math.abs(remainingHours)}h; department historical breach rate is ${histRate}%.`
        : `${remainingHours}h remaining; department historical breach rate is ${histRate}%.`;

      return {
        complaintId: String(r.complaintId),
        title: String(r.title),
        department: String(r.department),
        categoryId: String(r.categoryId ?? "UNSPECIFIED"),
        taluka: String(r.taluka ?? "UNCLEAR"),
        remainingHours,
        isOverdue,
        historicalBreachRatePercent: histRate,
        riskScore,
        riskLevel,
        riskReason,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore);

  return {
    historySummary: {
      totalHistoryRows,
      resolvedRows,
      overallAvgTurnaroundDays: round1(s.avgActual),
      overallAvgConfiguredSlaDays: round1(s.avgSla),
      overallBreachRatePercent:
        resolvedRows > 0 ? round1((totalBreaches / resolvedRows) * 100) : 0,
    },
    departmentMetrics,
    categoryMetrics,
    chronicHotspots,
    openCaseRisks,
    computedAt: new Date().toISOString(),
  };
}

export interface SlaSweepSummary {
  traceId: string;
  scanned: number;
  remindersTriggered: number;
  escalationsTriggered: number;
  skippedProtected: number;
  items: Array<{
    complaintId: string;
    action: "SLA_REMINDER" | "SLA_ESCALATION" | "NO_ACTION" | "PROTECTED_REVIEW_ONLY";
    remainingHours: number;
    escalationLevel: number;
  }>;
}

/**
 * Proactive SLA Sweep: scans all open complaints with policy state, fires idempotent
 * SLA_REMINDER (<=24h remaining) and SLA_ESCALATION (overdue) without altering original dates.
 */
export async function runProactiveSlaSweep(params: { actor: string }): Promise<SlaSweepSummary> {
  const prisma = getPrisma();
  const traceId = crypto.randomUUID();

  const openComplaints = await prisma.complaint.findMany({
    where: {
      status: { notIn: ["Resolved", "Closed", "Rejected", "Withdrawn"] },
      policyState: { isNot: null },
    },
    select: {
      id: true,
      department: true,
      status: true,
      submittedByUid: true,
      submittedByEmail: true,
      policyState: true,
    },
    take: 200,
  });

  let remindersTriggered = 0;
  let escalationsTriggered = 0;
  let skippedProtected = 0;
  const items: SlaSweepSummary["items"] = [];

  for (const c of openComplaints) {
    const ps = c.policyState!;
    const check = await executeCheckSlaTool({ complaintId: c.id, traceId, model: null });
    const snap = check.data as unknown as SlaStatusSnapshot;
    const isProtected = Boolean(ps.sensitive || ps.identityHiding || !ps.autoResolutionAllowed);

    if (snap.reminderDue) {
      // Atomic conditional claim prevents duplicate reminders when sweeps run concurrently.
      const claimed = await prisma.complaintPolicyState.updateMany({
        where: { complaintId: c.id, slaReminderSentAt: null },
        data: { slaReminderSentAt: new Date() },
      });
      if (claimed.count !== 1) {
        items.push({
          complaintId: c.id,
          action: "NO_ACTION",
          remainingHours: snap.remainingHours,
          escalationLevel: snap.escalationLevel,
        });
        continue;
      }
      if (isProtected) {
        skippedProtected += 1;
      }
      await executeSendMockWebhookTool({
        complaintId: c.id,
        eventType: "SLA_REMINDER",
        traceId,
        model: null,
      });
      await emitCitizenAndOutboxNotifications({
        complaintId: c.id,
        recipientUid: c.submittedByUid,
        recipientEmail: c.submittedByEmail,
        type: "ESCALATED",
        title: `SLA Reminder for ${c.id}`,
        message: `Your complaint deadline is approaching (${snap.remainingHours}h remaining). Supervisor notified proactively.`,
        department: c.department,
        status: c.status,
        sensitive: isProtected,
        traceId,
      });
      remindersTriggered += 1;
      items.push({
        complaintId: c.id,
        action: isProtected ? "PROTECTED_REVIEW_ONLY" : "SLA_REMINDER",
        remainingHours: snap.remainingHours,
        escalationLevel: snap.escalationLevel,
      });
      continue;
    }

    if (snap.escalationDue) {
      const esc = await executeEscalateTool({
        complaintId: c.id,
        traceId,
        model: null,
        reason: `Proactive SLA sweep by ${params.actor}: ${Math.abs(snap.remainingHours)}h overdue.`,
      });
      if (esc.allowed) {
        if (isProtected) skippedProtected += 1;
        await executeSendMockWebhookTool({
          complaintId: c.id,
          eventType: "SLA_ESCALATION",
          traceId,
          model: null,
        });
        await emitCitizenAndOutboxNotifications({
          complaintId: c.id,
          recipientUid: c.submittedByUid,
          recipientEmail: c.submittedByEmail,
          type: "ESCALATED",
          title: `SLA Escalation Alert (${c.id})`,
          message: `Complaint ${c.id} passed its target SLA and was escalated to level ${Number(esc.data.escalationLevel ?? snap.escalationLevel + 1)}.`,
          department: c.department,
          status: c.status,
          sensitive: isProtected,
          traceId,
        });
        escalationsTriggered += 1;
        items.push({
          complaintId: c.id,
          action: "SLA_ESCALATION",
          remainingHours: snap.remainingHours,
          escalationLevel: Number(esc.data.escalationLevel ?? snap.escalationLevel + 1),
        });
        continue;
      }
    }

    items.push({
      complaintId: c.id,
      action: "NO_ACTION",
      remainingHours: snap.remainingHours,
      escalationLevel: snap.escalationLevel,
    });
  }

  return {
    traceId,
    scanned: openComplaints.length,
    remindersTriggered,
    escalationsTriggered,
    skippedProtected,
    items,
  };
}
