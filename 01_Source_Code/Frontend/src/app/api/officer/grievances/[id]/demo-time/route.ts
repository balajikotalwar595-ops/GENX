import { NextRequest } from "next/server";
import { z } from "zod";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import { applyDemoTimeFastForward } from "@/backend/services/agentPolicyGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const demoTimeSchema = z
  .object({
    advanceHours: z.number().int().min(0).max(24 * 30).default(24),
    reset: z.boolean().default(false),
  })
  .strict();

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Demo-only fast-forward control to demonstrate SLA reminders and escalation idempotently. */
export async function POST(request: NextRequest, context: RouteContext) {
  const limited = checkRateLimit(request, "officer-demo-time", 30, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid grievance ID format." }, 400);
  }

  const parsedBody = await safeParseJson(request, 4 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = demoTimeSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson({ error: "Invalid demo-time payload." }, 400);
  }

  try {
    const result = await applyDemoTimeFastForward({
      complaintId: safeId,
      advanceHours: parsed.data.advanceHours,
      reset: parsed.data.reset,
    });
    if (!result) {
      return secureJson({ error: "Grievance or policy state not found." }, 404);
    }
    return secureJson(result, 200);
  } catch (error) {
    console.error(
      "POST /api/officer/grievances/[id]/demo-time failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return secureJson({ error: "Failed to fast-forward demo clock." }, 500);
  }
}
