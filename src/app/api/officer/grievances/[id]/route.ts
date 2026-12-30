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
import { getComplaintIntelligenceForOfficer } from "@/backend/services/complaintIntelligenceService";
import { updateOfficerGrievanceInDb } from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

const patchOfficerSchema = z
  .object({
    workflowStatus: z
      .enum([
        "Submitted",
        "Under Review",
        "Assigned",
        "In Progress",
        "Awaiting Verification",
        "Resolved",
        "Rejected",
      ])
      .optional(),
    note: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().min(1).max(2000))
      .optional(),
    resolutionSummary: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().max(1000))
      .optional(),
  })
  .strict();

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Officer-only detail intelligence endpoint (policy state, similar cases, duplicate suggestions, relatedIds, audit logs). */
export async function GET(request: NextRequest, context: RouteContext) {
  const limited = checkRateLimit(request, "officer-get", 120, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid grievance ID format." }, 400);
  }

  try {
    const intelligence = await getComplaintIntelligenceForOfficer(safeId);
    if (!intelligence) {
      return secureJson({ error: "Grievance not found" }, 404);
    }
    return secureJson(intelligence, 200);
  } catch (error) {
    console.error("GET /api/officer/grievances/[id] failed:", error);
    return secureJson(
      { error: "Failed to load grievance intelligence from PostgreSQL." },
      500,
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const limited = checkRateLimit(request, "officer-patch", 40, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid grievance ID format." }, 400);
  }

  const parsedBody = await safeParseJson(request, 32 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const parsed = patchOfficerSchema.safeParse(parsedBody.data);

    if (!parsed.success) {
      return secureJson(
        { error: "Invalid update payload", details: parsed.error.flatten().fieldErrors },
        400,
      );
    }

    const updated = await updateOfficerGrievanceInDb(safeId, parsed.data);
    if (!updated) {
      return secureJson({ error: "Grievance not found" }, 404);
    }

    return secureJson({ grievance: updated }, 200);
  } catch (error) {
    console.error("PATCH /api/officer/grievances/[id] failed:", error);
    return secureJson(
      { error: "Failed to update grievance in PostgreSQL." },
      500,
    );
  }
}
