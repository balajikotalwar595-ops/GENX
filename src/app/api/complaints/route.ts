import { NextRequest } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  createComplaintWithIntelligenceInDb,
  listComplaintsFromDb,
} from "@/backend/services/complaintService";
import { createComplaintSchema } from "@/backend/validators/complaint";

export const dynamic = "force-dynamic";

const emailQuerySchema = z.string().trim().email().max(254);

export async function GET(request: NextRequest) {
  const limited = checkRateLimit(request, "complaints-list", 120, 60_000);
  if (limited) return limited;

  try {
    const rawEmail = request.nextUrl.searchParams.get("email");
    let email: string | undefined;
    if (rawEmail !== null) {
      const parsedEmail = emailQuerySchema.safeParse(rawEmail);
      if (!parsedEmail.success) {
        return secureJson({ error: "Invalid email query parameter." }, 400);
      }
      email = parsedEmail.data;
    }

    const complaints = await listComplaintsFromDb(email);
    return secureJson({ complaints }, 200);
  } catch (error) {
    console.error("GET /api/complaints failed:", error);
    return secureJson(
      { error: "Failed to load complaints from PostgreSQL." },
      500,
    );
  }
}

export async function POST(request: NextRequest) {
  const limited = checkRateLimit(request, "complaints-create", 20, 60_000);
  if (limited) return limited;

  const parsedBody = await safeParseJson(request, 2 * 1024 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const parsed = createComplaintSchema.safeParse(parsedBody.data);

    if (!parsed.success) {
      return secureJson(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        400,
      );
    }

    if (!parsed.data.submittedByUid?.trim() || !parsed.data.submittedByEmail?.trim()) {
      return secureJson(
        { error: "Login required. Please sign in to submit a complaint." },
        401,
      );
    }

    const result = await createComplaintWithIntelligenceInDb(parsed.data);
    // Citizen responses must never expose other people's complaint IDs, titles, or relatedIds.
    // Full similarCases, duplicateSuggestions, and relatedIds are available on GET /api/officer/grievances/[id].
    return secureJson(
      {
        complaint: {
          ...result.complaint,
          relatedIds: [],
        },
        policyState: result.policyState,
        aiStatus: result.aiStatus,
        auditActions: result.auditActions,
      },
      201,
    );
  } catch (error) {
    console.error("POST /api/complaints failed:", error);
    return secureJson(
      { error: "Failed to save complaint in PostgreSQL." },
      500,
    );
  }
}
