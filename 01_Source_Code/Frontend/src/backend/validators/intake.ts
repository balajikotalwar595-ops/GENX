import { z } from "zod";
import { INTAKE_LIMITS, MAX_AI_QUESTIONS } from "@/backend/config/temporaryIntakePolicy";
import { validateImageDataUrlMagicBytes } from "@/backend/security/fileMagic";
import { COMPLAINT_CATEGORIES } from "@/data/dashboard";

export const intakeLocaleSchema = z.enum(["en", "hi", "mr"]);

export const intakeStepSchema = z.enum(["issue", "duration", "location", "impact", "review"]);

export const intakeCategorySchema = z.enum(
  COMPLAINT_CATEGORIES as readonly [
    "Roads & Infrastructure",
    "Water Supply",
    "Sanitation",
    "Electricity",
    "Public Safety",
    "Parks & Environment",
  ],
);

export const intakePrioritySchema = z.enum(["Low", "Medium", "High", "Critical"]);

export const intakeFieldKeySchema = z.enum([
  "title",
  "category",
  "categoryId",
  "priority",
  "description",
  "ward",
  "taluka",
  "location",
  "landmark",
  "duration",
  "impact",
]);

/**
 * Strict non-PII draft schema sent to `/api/intake/chat`.
 * Deliberately excludes name, email, phone, coordinates, and status fields.
 */
export const intakeDraftForAiSchema = z
  .object({
    title: z.string().max(160).optional(),
    category: z.union([intakeCategorySchema, z.literal("")]).optional(),
    categoryId: z.string().max(16).optional(),
    priority: intakePrioritySchema.optional(),
    description: z.string().max(5000).optional(),
    ward: z.string().max(120).optional(),
    taluka: z.string().max(80).optional(),
    location: z.string().max(240).optional(),
    landmark: z.string().max(200).optional(),
    duration: z.string().max(200).optional(),
    impact: z.string().max(400).optional(),
  })
  .strict();

export const intakeMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(INTAKE_LIMITS.maxMessageChars),
  })
  .strict();

export const intakeImageAttachmentSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    mimeType: z.enum(["image/jpeg", "image/jpg", "image/png", "image/webp"]),
    dataUrl: z
      .string()
      .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Invalid image data URL.")
      .max(550_000)
      .refine(validateImageDataUrlMagicBytes, {
        message: "Image content does not match declared JPEG, PNG, or WebP signature.",
      }),
    aiVerdict: z.string().max(40).optional(),
  })
  .strict();

export const intakeChatRequestSchema = z
  .object({
    locale: intakeLocaleSchema,
    messages: z.array(intakeMessageSchema).min(1).max(INTAKE_LIMITS.maxMessagesPerRequest),
    currentDraft: intakeDraftForAiSchema.optional(),
    manualFields: z.array(intakeFieldKeySchema).max(11).optional(),
    questionCount: z.number().int().min(0).max(MAX_AI_QUESTIONS),
    locationAlreadyShared: z.boolean().optional(),
    attachedFileCount: z.number().int().min(0).max(4).optional(),
    images: z.array(intakeImageAttachmentSchema).max(4).optional(),
  })
  .strict();

export type IntakeChatRequest = z.infer<typeof intakeChatRequestSchema>;

/**
 * Permissive wire schema sent to Gemini via Vercel AI SDK `Output.object()`.
 * Gemini's structured output enforces types/enums/required keys, NOT `maxLength`
 * or `maxItems`. Keeping length/item clamping in `normalizeAiIntakeLlmOutput`
 * prevents transient `AI_NoObjectGeneratedError` failures when the model writes
 * a slightly longer `reasoningSummary`, `quickReplies` item, or `skippedSteps`.
 */
export const aiIntakeLlmRawOutputSchema = z.object({
  assistantMessage: z
    .string()
    .describe(
      "Short, polite, empathetic acknowledgment in the target language (simple everyday Marathi for mr). Max 2 short sentences.",
    ),
  nextQuestion: z
    .string()
    .nullable()
    .describe(
      "Exactly ONE concise follow-up question for the most important missing detail, or null when readyForDraft is true.",
    ),
  activeStep: intakeStepSchema.describe(
    "Current intake step: issue, duration, location, impact, or review when readyForDraft is true.",
  ),
  skippedSteps: z
    .array(z.string())
    .describe(
      'Steps intentionally skipped because they are irrelevant to this complaint. Use only "duration" or "impact".',
    ),
  quickReplies: z
    .array(z.string())
    .describe("Up to 4 short, tappable quick-reply chips matching nextQuestion. Empty when readyForDraft is true."),
  readyForDraft: z
    .boolean()
    .describe("True once the issue and approximate location are clear, or when no more questions are needed."),
  extractedDraft: z.object({
    title: z.string().nullable(),
    category: intakeCategorySchema.nullable(),
    categoryId: z
      .string()
      .nullable()
      .describe(
        "Optional suggested policy categoryId ONLY from the active list when the issue description is clear; otherwise null. Never invent IDs.",
      ),
    priority: intakePrioritySchema.nullable(),
    description: z.string().nullable(),
    ward: z.string().nullable(),
    taluka: z
      .string()
      .nullable()
      .describe(
        "Known district taluka ONLY if the citizen explicitly stated it in their message; otherwise null. Never guess from coordinates or wards.",
      ),
    location: z.string().nullable(),
    landmark: z.string().nullable(),
    duration: z.string().nullable(),
    impact: z.string().nullable(),
  }),
  confidence: z
    .number()
    .describe("Self-assessed extraction confidence from 0 (uncertain) to 1 (clear and complete)."),
  suggestedSensitivity: z
    .boolean()
    .describe("True if the issue may involve danger, harassment, corruption, minors, or urgent safety risk."),
  requestLocation: z
    .boolean()
    .describe(
      "Invoke the request_location tool (set true) when location is missing and locationAlreadyShared is false so the browser asks permission.",
    ),
  requestLocationReason: z
    .string()
    .nullable()
    .describe("Short plain-language reason why approximate location is needed, or null."),
  reasoningSummary: z
    .string()
    .describe("Brief factual summary of why the category/priority was chosen or why human review may help."),
});

export type AiIntakeLlmRawOutput = z.infer<typeof aiIntakeLlmRawOutputSchema>;

/**
 * Strict normalized output schema enforced server-side before responding to the client.
 * Notice: NO `status`, `rejected`, or `closed` field exists — AI can never
 * reject or close a complaint by construction AND by server policy gate.
 */
export const aiIntakeLlmOutputSchema = z.object({
  assistantMessage: z.string().max(500),
  nextQuestion: z.string().max(300).nullable(),
  activeStep: intakeStepSchema,
  skippedSteps: z.array(z.enum(["duration", "impact"])).max(2),
  quickReplies: z.array(z.string().max(60)).max(INTAKE_LIMITS.maxQuickReplies),
  readyForDraft: z.boolean(),
  extractedDraft: z.object({
    title: z.string().max(160).nullable(),
    category: intakeCategorySchema.nullable(),
    categoryId: z.string().max(16).nullable(),
    priority: intakePrioritySchema.nullable(),
    description: z.string().max(2000).nullable(),
    ward: z.string().max(120).nullable(),
    taluka: z.string().max(80).nullable(),
    location: z.string().max(240).nullable(),
    landmark: z.string().max(200).nullable(),
    duration: z.string().max(200).nullable(),
    impact: z.string().max(400).nullable(),
  }),
  confidence: z.number().min(0).max(1),
  suggestedSensitivity: z.boolean(),
  requestLocation: z.boolean(),
  requestLocationReason: z.string().max(160).nullable(),
  reasoningSummary: z.string().max(240),
});

export type AiIntakeLlmOutput = z.infer<typeof aiIntakeLlmOutputSchema>;

function clampNullable(value: string | null | undefined, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export function normalizeAiIntakeLlmOutput(raw: AiIntakeLlmRawOutput): AiIntakeLlmOutput {
  const skippedSteps = Array.from(
    new Set(
      (raw.skippedSteps ?? []).filter(
        (step): step is "duration" | "impact" => step === "duration" || step === "impact",
      ),
    ),
  ).slice(0, 2);

  const quickReplies = (raw.quickReplies ?? [])
    .map((item) => (typeof item === "string" ? item.trim().slice(0, 60) : ""))
    .filter(Boolean)
    .slice(0, INTAKE_LIMITS.maxQuickReplies);

  const safeConfidence = Number.isFinite(raw.confidence)
    ? Math.min(1, Math.max(0, raw.confidence))
    : 0.5;

  return {
    assistantMessage: (raw.assistantMessage ?? "").trim().slice(0, 500),
    nextQuestion: clampNullable(raw.nextQuestion, 300),
    activeStep: raw.activeStep,
    skippedSteps,
    quickReplies,
    readyForDraft: Boolean(raw.readyForDraft),
    extractedDraft: {
      title: clampNullable(raw.extractedDraft?.title, 160),
      category: raw.extractedDraft?.category ?? null,
      categoryId: clampNullable(raw.extractedDraft?.categoryId, 16),
      priority: raw.extractedDraft?.priority ?? null,
      description: clampNullable(raw.extractedDraft?.description, 2000),
      ward: clampNullable(raw.extractedDraft?.ward, 120),
      taluka: clampNullable(raw.extractedDraft?.taluka, 80),
      location: clampNullable(raw.extractedDraft?.location, 240),
      landmark: clampNullable(raw.extractedDraft?.landmark, 200),
      duration: clampNullable(raw.extractedDraft?.duration, 200),
      impact: clampNullable(raw.extractedDraft?.impact, 400),
    },
    confidence: safeConfidence,
    suggestedSensitivity: Boolean(raw.suggestedSensitivity),
    requestLocation: Boolean(raw.requestLocation),
    requestLocationReason: clampNullable(raw.requestLocationReason, 160),
    reasoningSummary: (raw.reasoningSummary ?? "").trim().slice(0, 240),
  };
}

export const intakeTtsRequestSchema = z
  .object({
    locale: intakeLocaleSchema,
    text: z.string().trim().min(1).max(INTAKE_LIMITS.maxTtsChars),
  })
  .strict();

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/opus",
  "audio/flac",
  "video/webm",
]);

export const ALLOWED_AUDIO_EXTENSIONS = new Set([
  ".webm",
  ".wav",
  ".mp3",
  ".mpeg",
  ".mp4",
  ".m4a",
  ".ogg",
  ".oga",
  ".flac",
]);
