import { NextRequest } from "next/server";
import { z } from "zod";
import { isOwnerStrict, requireAuth } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  secureJson,
} from "@/backend/security/apiGuard";
import { validateImageDataUrlMagicBytes } from "@/backend/security/fileMagic";
import {
  intakeCategorySchema,
  intakeFieldKeySchema,
  intakePrioritySchema,
  intakeStepSchema,
} from "@/backend/validators/intake";
import {
  getAiChatSessionOwner,
  listAiChatSessionsFromDb,
  upsertAiChatSessionInDb,
  type UpsertAiChatSessionInput,
} from "@/backend/services/intakeSessionService";

export const dynamic = "force-dynamic";

const emailQuerySchema = z.string().trim().email().max(254);

const storedDraftSchema = z
  .object({
    title: z.string().max(160).optional().default(""),
    category: z.union([intakeCategorySchema, z.literal("")]).optional().default(""),
    categoryId: z.string().max(16).optional().default(""),
    priority: intakePrioritySchema.optional().default("Medium"),
    description: z.string().max(5000).optional().default(""),
    ward: z.string().max(120).optional().default(""),
    taluka: z.string().max(80).optional().default(""),
    location: z.string().max(240).optional().default(""),
    landmark: z.string().max(200).optional().default(""),
    duration: z.string().max(200).optional().default(""),
    impact: z.string().max(400).optional().default(""),
  })
  .strict();

const storedManualFieldsSchema = z
  .partialRecord(intakeFieldKeySchema, z.boolean())
  .refine((obj) => Object.keys(obj).length <= 12, "Too many manual field flags.");

const storedPolicySchema = z
  .object({
    emergency: z.boolean(),
    emergencyCategories: z
      .array(z.enum(["fire", "electric_shock", "injury", "violence"]))
      .max(4),
    emergencyMessage: z.string().max(600).nullable(),
    needsHumanReview: z.boolean(),
    reviewReasons: z.array(z.string().max(64)).max(16),
    minimumPriority: intakePrioritySchema.nullable(),
    canRejectOrClose: z.literal(false),
  })
  .strict();

const storedAttachmentSchema = z
  .object({
    id: z.string().max(120),
    name: z.string().max(255),
    mimeType: z.string().max(80),
    previewDataUrl: z
      .string()
      .max(550_000)
      .refine(
        (v) =>
          v === "" ||
          (v.startsWith("data:image/") && validateImageDataUrlMagicBytes(v)),
        "Invalid attachment image signature.",
      ),
    aiVerdict: z.string().max(64).optional(),
  })
  .strict();

const storedSnapshotSchema = z
  .object({
    draft: storedDraftSchema,
    manualFields: storedManualFieldsSchema,
    pendingSuggestions: z
      .partialRecord(intakeFieldKeySchema, z.string().max(2000))
      .optional()
      .default({}),
    activeStep: intakeStepSchema,
    skippedSteps: z.array(z.enum(["duration", "impact"])).max(2),
    questionCount: z.number().int().min(0).max(20),
    draftReady: z.boolean(),
    policy: storedPolicySchema.nullable(),
    confidence: z.number().min(0).max(1).nullable(),
  })
  .strict();

const storedMessageSchema = z
  .object({
    id: z.string().min(1).max(120),
    role: z.enum(["user", "assistant"]),
    content: z.string().max(4000),
    attachments: z.array(storedAttachmentSchema).max(4).optional(),
    quickReplies: z.array(z.string().max(120)).max(6).optional(),
    step: intakeStepSchema.optional(),
    createdAt: z.string().max(64),
    hiddenFromUi: z.boolean().optional(),
    selectedOption: z.string().max(200).optional(),
    optionsLocked: z.boolean().optional(),
    feedback: z.enum(["like", "dislike"]).nullable().optional(),
    snapshotBefore: storedSnapshotSchema.optional(),
    locationToolState: z
      .enum(["requesting", "granted", "denied", "unavailable"])
      .optional(),
  })
  .strict();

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
    messages: z.array(storedMessageSchema).max(100),
    draft: storedDraftSchema,
    manualFields: storedManualFieldsSchema.default({}),
    activeStep: intakeStepSchema,
    skippedSteps: z.array(z.enum(["duration", "impact"])).max(2).default([]),
    questionCount: z.number().int().min(0).max(20),
    draftReady: z.boolean(),
    policy: storedPolicySchema.nullable().default(null),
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
