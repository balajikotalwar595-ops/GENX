import { NextRequest } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
} from "@/backend/security/apiGuard";
import {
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

  try {
    const rawEmail = request.nextUrl.searchParams.get("email");
    let email: string | undefined;
    if (rawEmail !== null && rawEmail.trim() !== "") {
      const parsedEmail = emailQuerySchema.safeParse(rawEmail);
      if (!parsedEmail.success) {
        return secureJson({ error: "Invalid email parameter." }, 400);
      }
      email = parsedEmail.data;
    }

    const sessions = await listAiChatSessionsFromDb(email);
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

  const parsedBody = await safeParseJson(request, 256 * 1024);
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

    const session = await upsertAiChatSessionInDb(
      parsed.data as unknown as UpsertAiChatSessionInput,
    );
    return secureJson({ session }, 200);
  } catch (error) {
    console.error("POST /api/intake/sessions failed:", error);
    return secureJson(
      { error: "Failed to save AI chat session to PostgreSQL." },
      500,
    );
  }
}
