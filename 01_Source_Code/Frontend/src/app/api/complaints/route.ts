import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  createComplaintWithIntelligenceInDb,
  listComplaintsPageFromDb,
} from "@/backend/services/complaintService";
import { createComplaintSchema } from "@/backend/validators/complaint";

export const dynamic = "force-dynamic";

const emailQuerySchema = z.string().trim().email().max(254);

export async function GET(request: NextRequest) {
  const limited = checkRateLimit(request, "complaints-list", 120, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const rawEmail = request.nextUrl.searchParams.get("email");
    let emailParam: string | undefined;
    if (rawEmail !== null) {
      const parsedEmail = emailQuerySchema.safeParse(rawEmail);
      if (!parsedEmail.success) {
        return secureJson({ error: "Invalid email query parameter." }, 400);
      }
      emailParam = parsedEmail.data.toLowerCase();
    }

    const rawCursor = request.nextUrl.searchParams.get("cursor");
    const rawLimit = request.nextUrl.searchParams.get("limit");
    const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 50;
    const limit = Number.isFinite(parsedLimit) ? Math.max(1, Math.min(100, parsedLimit)) : 50;

    if (auth.user.role === "OFFICER") {
      const page = await listComplaintsPageFromDb(
        emailParam ? { email: emailParam } : undefined,
        { maskSensitiveForNonOwner: true, cursor: rawCursor, limit },
      );
      const sanitized = page.complaints.map((item) => {
        const ownsByEmail =
          Boolean(auth.user.emailVerified && auth.user.email && item.submittedByEmail) &&
          item.submittedByEmail!.toLowerCase() === auth.user.email!.toLowerCase();
        return ownsByEmail
          ? item
          : { ...item, submittedByName: undefined, submittedByEmail: undefined };
      });
      return secureJson({ complaints: sanitized, nextCursor: page.nextCursor }, 200);
    }

    // Citizens may only read their own complaints; block querying someone else's email.
    if (
      emailParam &&
      (!auth.user.email || emailParam !== auth.user.email.toLowerCase())
    ) {
      return secureJson(
        { error: "Forbidden. You may only view your own complaints." },
        403,
      );
    }

    const page = await listComplaintsPageFromDb(
      {
        uid: auth.user.uid,
        email: auth.user.emailVerified ? (auth.user.email ?? undefined) : undefined,
      },
      { cursor: rawCursor, limit },
    );
    return secureJson({ complaints: page.complaints, nextCursor: page.nextCursor }, 200);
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

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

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

    // Bind ownership strictly from the cryptographically verified server session.
    // Persist email ONLY when emailVerified is true.
    const verifiedPayload = {
      ...parsed.data,
      submittedByUid: auth.user.uid,
      submittedByEmail:
        auth.user.emailVerified && auth.user.email ? auth.user.email : undefined,
      submittedByEmailVerified: auth.user.emailVerified,
      submittedByName: auth.user.name ?? parsed.data.submittedByName,
    };

    const result = await createComplaintWithIntelligenceInDb(verifiedPayload);
    // Citizen responses must never expose other people's complaint IDs, titles, or relatedIds.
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
