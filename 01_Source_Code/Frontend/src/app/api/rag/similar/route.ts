import { z } from "zod";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
} from "@/backend/security/apiGuard";
import { findSimilarGrievances } from "@/backend/services/ragSearchService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const similarRequestSchema = z
  .object({
    query: z.string().trim().min(2, "Query must be at least 2 characters.").max(1000),
    limit: z.number().int().min(1).max(20).default(5),
    categoryId: z
      .string()
      .trim()
      .regex(/^C\d{3}$/, "Invalid category ID.")
      .optional(),
    taluka: z.string().trim().min(1).max(80).optional(),
    resolvedOnly: z.boolean().default(false),
  })
  .strict();

function isUpstreamRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const rec = err as { statusCode?: unknown; message?: unknown; cause?: unknown };
  if (rec.statusCode === 429) return true;
  if (
    typeof rec.message === "string" &&
    /\b(429|rate\s*limit|quota|resource_exhausted)\b/i.test(rec.message)
  ) {
    return true;
  }
  return rec.cause ? isUpstreamRateLimitError(rec.cause) : false;
}

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "rag-similar", 30, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const parsedBody = await safeParseJson(request, 16 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = similarRequestSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson(
      {
        error: "Invalid similarity search request.",
        details: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  try {
    const result = await findSimilarGrievances(parsed.data);
    return secureJson(result, 200);
  } catch (err) {
    if (err instanceof Error && err.message === "GEMINI_API_KEY_MISSING") {
      return secureJson({ error: "Embedding service is not configured." }, 503);
    }
    if (err instanceof Error && err.message === "EMPTY_QUERY_AFTER_REDACTION") {
      return secureJson(
        { error: "Query must contain non-personal issue details." },
        400,
      );
    }
    if (isUpstreamRateLimitError(err)) {
      return secureJson(
        { error: "Embedding rate limit reached. Please retry shortly." },
        429,
      );
    }
    console.error("POST /api/rag/similar failed:", err instanceof Error ? err.message : "Unknown error");
    return secureJson({ error: "Failed to search similar grievances." }, 500);
  }
}
