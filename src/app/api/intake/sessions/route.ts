import { NextRequest } from "next/server";
import { z } from "zod";
import { isOwnerStrict, requireAuth } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  getAiChatSessionOwner,
  listAiChatSessionsFromDb,
  upsertAiChatSessionInDb,
  type UpsertAiChatSessionInput,
} from "@/backend/services/intakeSessionService";

export const dynamic = "force-dynamic";

const emailQuerySchema = z.string().trim().email().max(254);

const upsertSessionSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(4)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid session ID"),
    title: z.string().trim().min(1).max(160),
    userUid: z.string().trim().max(128).optional(),
    userEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
    messages: z.array(z.unknown()).max(100),
    draft: z.record(z.string(), z.unknown()),
    manualFields: z.record(z.string(), z.unknown()).default({}),
    activeStep: z.enum(["issue", "duration", "location", "impact", "review"]),
    skippedSteps: z.array(z.enum(["duration", "impact"])).max(2).default([]),
    questionCount: z.number().int().min(0).max(20),
    draftReady: z.boolean(),
    policy: z.record(z.string(), z.unknown()).nullable().default(null),
    confidence: z.number().min(0).max(1).nullable().default(null),
  })
  .strict();

export async function GET(request: NextRequest) {
  const limited = checkRateLimit(request, "intake-sessions-list", 120, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const rawEmail = request.nextUrl.searchParams.get("email");
    if (rawEmail !== null && rawEmail.trim() !== "") {
      const parsedEmail = emailQuerySchema.safeParse(rawEmail);
      if (!parsedEmail.success) {
        return secureJson({ error: "Invalid email parameter." }, 400);
      }
      if (
        !auth.user.email ||
        parsedEmail.data.toLowerCase() !== auth.user.email.toLowerCase()
      ) {
        return secureJson(
          { error: "Forbidden. You may only list your own chat sessions." },
          403,
        );
      }
    }

    const sessions = await listAiChatSessionsFromDb({
      uid: auth.user.uid,
      email: auth.user.emailVerified ? auth.user.email : null,
    });
    return secureJson({ sessions }, 200);
  } catch (error) {
    console.error("GET /api/intake/sessions failed:", error);
    return secureJson(
      { error: "Failed to load AI chat history from PostgreSQL." },
      500,
    );
  }
}

export async function POST(request: NextRequest) {
  const limited = checkRateLimit(request, "intake-sessions-save", 60, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const parsedBody = await safeParseJson(request, 1536 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const parsed = upsertSessionSchema.safeParse(parsedBody.data);
    if (!parsed.success) {
      return secureJson(
        {
          error: "Invalid chat session payload.",
          details: parsed.error.flatten().fieldErrors,
        },
        400,
      );
    }

    // Prevent hijacking another user's existing chat session by ID.
    const existingOwner = await getAiChatSessionOwner(parsed.data.id);
    if (
      existingOwner &&
      !isOwnerStrict(auth.user, existingOwner.userUid, existingOwner.userEmail)
    ) {
      return secureJson(
        { error: "Forbidden. You do not own this chat session." },
        403,
      );
    }

    // Ownership is bound strictly from the verified server session; persist email ONLY when verified.
    const session = await upsertAiChatSessionInDb({
      ...(parsed.data as unknown as UpsertAiChatSessionInput),
      userUid: auth.user.uid,
      userEmail: auth.user.emailVerified && auth.user.email ? auth.user.email : undefined,
    });
    return secureJson({ session }, 200);
  } catch (error) {
    console.error("POST /api/intake/sessions failed:", error);
    return secureJson(
      { error: "Failed to save AI chat session to PostgreSQL." },
      500,
    );
  }
}
