import { NextRequest } from "next/server";
import { z } from "zod";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  sanitizeRouteId,
  secureJson,
  stripControlChars,
} from "@/backend/security/apiGuard";
import {
  DuplicateDecisionError,
  decideDuplicateSuggestion,
} from "@/backend/services/duplicateDecisionService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const decisionSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(500))
      .optional(),
  })
  .strict();

interface RouteContext {
  params: Promise<{ suggestionId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const limited = checkRateLimit(request, "officer-duplicate-decision", 40, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const { suggestionId } = await context.params;
  const safeId = sanitizeRouteId(suggestionId);
  if (!safeId) {
    return secureJson({ error: "Invalid suggestion ID." }, 400);
  }

  const parsedBody = await safeParseJson(request, 8 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = decisionSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson(
      { error: "Invalid decision payload.", details: parsed.error.flatten().fieldErrors },
      400,
    );
  }

  try {
    const result = await decideDuplicateSuggestion({
      suggestionId: safeId,
      decision: parsed.data.decision,
      note: parsed.data.note,
    });
    return secureJson(result, 200);
  } catch (err) {
    if (err instanceof DuplicateDecisionError) {
      return secureJson({ error: err.message, errorCode: err.code }, 404);
    }
    console.error(
      "POST /api/officer/duplicates/[suggestionId]/decision failed:",
      err instanceof Error ? err.message : "Unknown error",
    );
    return secureJson({ error: "Failed to record duplicate decision." }, 500);
  }
}
