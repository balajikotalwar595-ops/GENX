import { z } from "zod";
import { INTAKE_LIMITS, MAX_AI_QUESTIONS } from "@/backend/config/temporaryIntakePolicy";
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
  "priority",
  "description",
  "ward",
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
    priority: intakePrioritySchema.optional(),
    description: z.string().max(5000).optional(),
    ward: z.string().max(120).optional(),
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

export const intakeChatRequestSchema = z
  .object({
    locale: intakeLocaleSchema,
    messages: z.array(intakeMessageSchema).min(1).max(INTAKE_LIMITS.maxMessagesPerRequest),
    currentDraft: intakeDraftForAiSchema.optional(),
    manualFields: z.array(intakeFieldKeySchema).max(9).optional(),
    questionCount: z.number().int().min(0).max(MAX_AI_QUESTIONS),
    locationAlreadyShared: z.boolean().optional(),
    attachedFileCount: z.number().int().min(0).max(4).optional(),
  })
  .strict();

export type IntakeChatRequest = z.infer<typeof intakeChatRequestSchema>;

/**
 * Structured output schema returned by Gemini via Vercel AI SDK.
 * Notice: NO `status`, `rejected`, or `closed` field exists — AI can never
 * reject or close a complaint by construction AND by server policy gate.
 */
export const aiIntakeLlmOutputSchema = z.object({
  assistantMessage: z
    .string()
    .max(500)
    .describe(
      "Short, polite, empathetic acknowledgment in the target language (simple everyday Marathi for mr). Max 2 short sentences.",
    ),
  nextQuestion: z
    .string()
    .max(300)
    .nullable()
    .describe(
      "Exactly ONE concise follow-up question for the most important missing detail, or null when readyForDraft is true.",
    ),
  activeStep: intakeStepSchema.describe(
    "Current intake step: issue, duration, location, impact, or review when readyForDraft is true.",
  ),
  skippedSteps: z
    .array(z.enum(["duration", "impact"]))
    .max(2)
    .describe("Steps intentionally skipped because they are irrelevant to this complaint."),
  quickReplies: z
    .array(z.string().max(60))
    .max(INTAKE_LIMITS.maxQuickReplies)
    .describe("Up to 4 short, tappable quick-reply chips matching nextQuestion. Empty when readyForDraft is true."),
  readyForDraft: z
    .boolean()
    .describe("True once the issue and approximate location are clear, or when no more questions are needed."),
  extractedDraft: z.object({
    title: z.string().max(160).nullable(),
    category: intakeCategorySchema.nullable(),
    priority: intakePrioritySchema.nullable(),
    description: z.string().max(2000).nullable(),
    ward: z.string().max(120).nullable(),
    location: z.string().max(240).nullable(),
    landmark: z.string().max(200).nullable(),
    duration: z.string().max(200).nullable(),
    impact: z.string().max(400).nullable(),
  }),
  confidence: z
    .number()
    .min(0)
    .max(1)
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
    .max(160)
    .nullable()
    .describe("Short plain-language reason why approximate location is needed, or null."),
  reasoningSummary: z
    .string()
    .max(240)
    .describe("Brief factual summary of why the category/priority was chosen or why human review may help."),
});

export type AiIntakeLlmOutput = z.infer<typeof aiIntakeLlmOutputSchema>;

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
