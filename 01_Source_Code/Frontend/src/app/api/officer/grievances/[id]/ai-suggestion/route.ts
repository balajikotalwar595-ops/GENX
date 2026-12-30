import { NextRequest } from "next/server";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  OfficerSuggestionError,
  generateOfficerAiSuggestion,
} from "@/backend/services/officerSuggestionService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Generates an advisory-only AI suggestion for a grievance using redacted text,
 * active policy result, and resolved non-sensitive similar cases.
 * Rate limited to 10 requests/minute per IP.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const limited = checkRateLimit(request, "officer-ai-suggestion", 10, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid grievance ID format." }, 400);
  }

  try {
    const suggestion = await generateOfficerAiSuggestion(safeId);
    return secureJson({ suggestion }, 200);
  } catch (err) {
    if (err instanceof OfficerSuggestionError) {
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
      "POST /api/officer/grievances/[id]/ai-suggestion failed:",
      err instanceof Error ? err.message : "Unknown error",
    );
    return secureJson(
      { error: "Unable to generate AI suggestion right now.", errorCode: "AI_UNAVAILABLE" },
      502,
    );
  }
}
