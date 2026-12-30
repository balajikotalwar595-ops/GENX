import { NextRequest } from "next/server";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  OfficerAgentError,
  runOfficerAgentActions,
} from "@/backend/services/officerAgentService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const limited = checkRateLimit(request, "officer-agent-actions", 10, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid grievance ID format." }, 400);
  }

  try {
    const result = await runOfficerAgentActions(safeId);
    return secureJson(result, 200);
  } catch (err) {
    if (err instanceof OfficerAgentError) {
      const status =
        err.code === "NOT_FOUND"
          ? 404
          : err.code === "RATE_LIMITED_429"
            ? 429
            : err.code === "AI_NOT_CONFIGURED"
              ? 503
              : 502;
      return secureJson({ error: err.message, errorCode: err.code }, status);
    }
    console.error(
      "POST /api/officer/grievances/[id]/agent-actions failed:",
      err instanceof Error ? err.message : "Unknown error",
    );
    return secureJson({ error: "Failed to run agent actions." }, 502);
  }
}
