import crypto from "node:crypto";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { Output, generateText, streamText } from "ai";
import { emitLangfuseSpan } from "@/backend/observability/langfuse";
import { requireAuth } from "@/backend/auth/firebaseAuth";
import {
  INTAKE_LIMITS,
  MAX_AI_QUESTIONS,
  isGreetingOnlyConversation,
} from "@/backend/config/temporaryIntakePolicy";
import { redactPiiForLlm } from "@/backend/security/piiRedactor";
import { checkRateLimit, getClientIp } from "@/backend/security/rateLimit";
import {
  applyPriorityFloor,
  evaluateEmergencyOnly,
  evaluateIntakePolicy,
} from "@/backend/services/intakePolicyGate";
import { buildIntakeSystemPrompt, buildUntrustedMessages } from "@/backend/services/intakePrompt";
import { buildRequestLocationToolEvent } from "@/backend/services/intakeTools";
import { getActivePolicyOptions } from "@/backend/services/policyOptionsService";
import {
  aiIntakeLlmOutputSchema,
  aiIntakeLlmRawOutputSchema,
  intakeChatRequestSchema,
  normalizeAiIntakeLlmOutput,
  type AiIntakeLlmRawOutput,
} from "@/backend/validators/intake";
import { WARD_OPTIONS } from "@/data/dashboard";
import type { AiTurnPayload, IntakeStep, IntakeStreamEvent, PartialIntakeDraft } from "@/types/intake";

const VALID_INTAKE_STEPS = new Set<IntakeStep>(["issue", "duration", "location", "impact", "review"]);

function isUpstreamRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const rec = err as { statusCode?: unknown; message?: unknown; cause?: unknown };
  if (rec.statusCode === 429) return true;
  if (typeof rec.message === "string" && /\b(429|rate\s*limit|quota|resource_exhausted)\b/i.test(rec.message)) {
    return true;
  }
  return rec.cause ? isUpstreamRateLimitError(rec.cause) : false;
}

function describeSafeError(err: unknown): string {
  if (!err || typeof err !== "object") return String(err);
  const rec = err as { name?: unknown; statusCode?: unknown; message?: unknown };
  const parts = [
    typeof rec.name === "string" ? rec.name : "Error",
    typeof rec.statusCode === "number" ? `status=${rec.statusCode}` : null,
    typeof rec.message === "string" ? rec.message.slice(0, 180) : null,
  ].filter(Boolean);
  return parts.join(" | ");
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function encodeNdjson(event: IntakeStreamEvent): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(event)}\n`);
}

function emptyPolicy() {
  return {
    emergency: false,
    emergencyCategories: [],
    emergencyMessage: null,
    needsHumanReview: false,
    reviewReasons: [],
    minimumPriority: null,
    canRejectOrClose: false as const,
  };
}

const WARD_MATCH_TOKENS: Record<string, readonly string[]> = {
  "Ward 3 – Civil Lines": ["ward 3", "civil lines", "वार्ड 3", "सिव्हिल लाइन्स", "सिविल लाइन्स"],
  "Ward 5 – Shivaji Nagar": ["ward 5", "shivaji nagar", "वार्ड 5", "शिवाजी नगर"],
  "Ward 7 – Lakeview": ["ward 7", "lakeview", "lake view", "वार्ड 7", "लेकव्ह्यू", "लेकव्यू"],
  "Ward 9 – Station Road": ["ward 9", "station road", "वार्ड 9", "स्टेशन रोड"],
  "Ward 12 – Sector 12": ["ward 12", "sector 12", "वार्ड 12", "सेक्टर 12"],
  "Ward 14 – MG Road": ["ward 14", "mg road", "m.g. road", "वार्ड 14", "एमजी रोड"],
};

function isWardMentionedByCitizen(ward: string, rawUserTexts: readonly string[]): boolean {
  const tokens = WARD_MATCH_TOKENS[ward];
  if (!tokens) return false;
  const combined = rawUserTexts.join(" ").toLowerCase();
  return tokens.some((tok) => combined.includes(tok));
}

function filterAllowedQuickReplies(replies: string[]): string[] {
  const allowedWards = new Set<string>(WARD_OPTIONS as readonly string[]);
  const wardLikeRe = /\b(ward\s*\d+|वार्ड\s*\d+)\b/i;
  return replies
    .map((r) => r.trim())
    .filter((r) => {
      if (!r) return false;
      if (wardLikeRe.test(r)) {
        return allowedWards.has(r);
      }
      return true;
    })
    .slice(0, INTAKE_LIMITS.maxQuickReplies);
}

function isTalukaMentionedByCitizen(taluka: string, rawUserTexts: readonly string[]): boolean {
  const escaped = taluka.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\b${escaped}\\b`, "i");
  return rawUserTexts.some((txt) => re.test(txt));
}

function cleanExtractedDraft(
  raw: {
    title: string | null;
    category: string | null;
    categoryId: string | null;
    priority: "Low" | "Medium" | "High" | "Critical" | null;
    description: string | null;
    ward: string | null;
    taluka: string | null;
    location: string | null;
    landmark: string | null;
    duration: string | null;
    impact: string | null;
  },
  minimumPriority: "Low" | "Medium" | "High" | "Critical" | null,
  rawUserTexts: readonly string[],
  activeCategoryIds: Set<string>,
  knownTalukas: Set<string>,
): PartialIntakeDraft {
  const draft: PartialIntakeDraft = {};
  if (raw.title?.trim()) draft.title = raw.title.trim().slice(0, 160);
  if (raw.category) draft.category = raw.category;
  // Server-side validation: allow suggested categoryId ONLY if present in active policy list.
  if (raw.categoryId?.trim()) {
    const normalizedId = raw.categoryId.trim().toUpperCase();
    if (activeCategoryIds.has(normalizedId)) {
      draft.categoryId = normalizedId;
    }
  }
  if (raw.priority) {
    draft.priority = applyPriorityFloor(raw.priority, minimumPriority);
  } else if (minimumPriority) {
    draft.priority = minimumPriority;
  }
  if (raw.description?.trim()) draft.description = raw.description.trim().slice(0, 2000);
  // Anti-hallucination guard: only fill ward if it is in WARD_OPTIONS AND mentioned by citizen.
  if (
    raw.ward &&
    (WARD_OPTIONS as readonly string[]).includes(raw.ward) &&
    isWardMentionedByCitizen(raw.ward, rawUserTexts)
  ) {
    draft.ward = raw.ward;
  }
  // Anti-hallucination guard: only fill taluka if it is in knownTalukas AND explicitly mentioned by citizen.
  if (raw.taluka?.trim()) {
    const target = raw.taluka.trim().toLowerCase();
    for (const known of knownTalukas) {
      if (known.toLowerCase() === target && isTalukaMentionedByCitizen(known, rawUserTexts)) {
        draft.taluka = known;
        break;
      }
    }
  }
  if (raw.location?.trim()) draft.location = raw.location.trim().slice(0, 240);
  if (raw.landmark?.trim()) draft.landmark = raw.landmark.trim().slice(0, 200);
  if (raw.duration?.trim()) draft.duration = raw.duration.trim().slice(0, 200);
  if (raw.impact?.trim()) draft.impact = raw.impact.trim().slice(0, 400);
  return draft;
}

export async function POST(request: Request): Promise<Response> {
  const ipRate = checkRateLimit("intake-chat-ip", getClientIp(request), {
    maxRequests: 120,
  });
  if (!ipRate.allowed) {
    return Response.json(
      {
        type: "error",
        errorCode: "rate_limited",
        message: "Too many AI requests. Please wait a moment or continue in Fill Manually mode.",
        fallbackToManual: true,
        policy: emptyPolicy(),
      } satisfies IntakeStreamEvent,
      {
        status: 429,
        headers: {
          "Retry-After": String(ipRate.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit("intake-chat", `uid:${auth.user.uid}`);

  if (!rate.allowed) {
    const errorEvent: IntakeStreamEvent = {
      type: "error",
      errorCode: "rate_limited",
      message: "Too many AI requests. Please wait a moment or continue in Fill Manually mode.",
      fallbackToManual: true,
      policy: emptyPolicy(),
    };
    return new Response(JSON.stringify(errorEvent), {
      status: 429,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Retry-After": String(rate.retryAfterSeconds),
        "X-RateLimit-Limit": String(rate.limit),
        "X-RateLimit-Remaining": "0",
        "Cache-Control": "no-store",
      },
    });
  }

  let rawBodyText: string;
  try {
    rawBodyText = await request.text();
  } catch {
    return Response.json(
      {
        type: "error",
        errorCode: "invalid_request",
        message: "Unable to read request body.",
        fallbackToManual: true,
        policy: emptyPolicy(),
      } satisfies IntakeStreamEvent,
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (Buffer.byteLength(rawBodyText, "utf8") > INTAKE_LIMITS.maxBodyBytes) {
    return Response.json(
      {
        type: "error",
        errorCode: "invalid_request",
        message: "Request payload exceeds the allowed size limit.",
        fallbackToManual: true,
        policy: emptyPolicy(),
      } satisfies IntakeStreamEvent,
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBodyText);
  } catch {
    return Response.json(
      {
        type: "error",
        errorCode: "invalid_request",
        message: "Invalid JSON payload.",
        fallbackToManual: true,
        policy: emptyPolicy(),
      } satisfies IntakeStreamEvent,
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const validated = intakeChatRequestSchema.safeParse(parsedJson);
  if (!validated.success) {
    return Response.json(
      {
        type: "error",
        errorCode: "invalid_request",
        message: "Request validation failed. Please review your message and try again.",
        fallbackToManual: true,
        policy: emptyPolicy(),
      } satisfies IntakeStreamEvent,
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const {
    locale,
    messages,
    currentDraft,
    manualFields,
    questionCount,
    locationAlreadyShared,
    attachedFileCount,
    images,
  } = validated.data;

  // Run deterministic emergency & sensitive checks BEFORE calling the LLM.
  // Raw citizen text is evaluated in memory only and never logged.
  const rawUserTexts = messages.filter((m) => m.role === "user").map((m) => m.content);
  const preCheckPolicy = evaluateEmergencyOnly(rawUserTexts, locale);

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  const modelName = process.env.GEMINI_MODEL?.trim();

  if (!apiKey || !modelName) {
    const unavailablePolicy = evaluateIntakePolicy({
      rawUserTexts,
      locale,
      aiUnavailable: true,
    });
    return Response.json(
      {
        type: "error",
        errorCode: "ai_not_configured",
        message: "AI assistant is not configured on this server. Please continue in Fill Manually mode.",
        fallbackToManual: true,
        policy: unavailablePolicy,
      } satisfies IntakeStreamEvent,
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": String(rate.remaining),
        },
      },
    );
  }

  // Redact phone numbers, emails, Aadhaar-like IDs, and decimal coordinates before sending to Gemini.
  const redactedMessages = messages.map((m) =>
    m.role === "user" ? { role: m.role, content: redactPiiForLlm(m.content) } : m,
  );

  const sanitizedDraft = currentDraft
    ? Object.fromEntries(
        Object.entries(currentDraft).map(([k, v]) => [k, typeof v === "string" ? redactPiiForLlm(v) : v]),
      )
    : undefined;

  let policyCategories: Array<{ categoryId: string; category: string; subcategory: string }> = [];
  let knownTalukas: string[] = [];
  try {
    const opts = await getActivePolicyOptions();
    policyCategories = opts.categories.map((c) => ({
      categoryId: c.categoryId,
      category: c.category,
      subcategory: c.subcategory,
    }));
    knownTalukas = opts.talukas;
  } catch (optErr) {
    console.warn("[intake/chat] Failed to load active policy options:", describeSafeError(optErr));
  }
  const activeCategoryIds = new Set(policyCategories.map((c) => c.categoryId));
  const knownTalukaSet = new Set(knownTalukas);

  const google = createGoogleGenerativeAI({ apiKey });
  const systemPrompt = buildIntakeSystemPrompt({
    locale,
    questionCount,
    maxQuestions: MAX_AI_QUESTIONS,
    currentDraft: sanitizedDraft,
    manualFields,
    emergencyDetected: preCheckPolicy.emergency,
    locationAlreadyShared: Boolean(locationAlreadyShared || currentDraft?.location?.trim()),
    attachedFileCount: Math.max(attachedFileCount ?? 0, images?.length ?? 0),
    attachedImageCount: images?.length ?? 0,
    policyCategories,
    knownTalukas,
  });
  const llmMessages = buildUntrustedMessages(redactedMessages, images);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        // Send deterministic emergency / sensitivity policy immediately before model latency.
        if (preCheckPolicy.emergency || preCheckPolicy.needsHumanReview) {
          controller.enqueue(encodeNdjson({ type: "policy", policy: preCheckPolicy }));
        }

        let rawOutput: AiIntakeLlmRawOutput;
        const turnStartMs = Date.now();
        try {
          const result = streamText({
            model: google(modelName),
            system: systemPrompt,
            messages: llmMessages,
            output: Output.object({ schema: aiIntakeLlmRawOutputSchema }),
            temperature: 0.2,
            maxOutputTokens: 2048,
            maxRetries: 2,
            abortSignal: request.signal,
          });

          let lastSnapshot = "";
          for await (const partial of result.partialOutputStream) {
            if (!partial || typeof partial !== "object") continue;
            const safeStep =
              typeof partial.activeStep === "string" &&
              VALID_INTAKE_STEPS.has(partial.activeStep as IntakeStep)
                ? (partial.activeStep as IntakeStep)
                : undefined;
            const partialEvent: IntakeStreamEvent = {
              type: "partial",
              assistantMessage:
                typeof partial.assistantMessage === "string" ? partial.assistantMessage : undefined,
              nextQuestion:
                typeof partial.nextQuestion === "string" || partial.nextQuestion === null
                  ? partial.nextQuestion
                  : undefined,
              quickReplies: Array.isArray(partial.quickReplies)
                ? partial.quickReplies
                    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
                    .slice(0, INTAKE_LIMITS.maxQuickReplies)
                : undefined,
              activeStep: safeStep,
            };
            const serialized = JSON.stringify(partialEvent);
            if (serialized !== lastSnapshot) {
              lastSnapshot = serialized;
              controller.enqueue(encodeNdjson(partialEvent));
            }
          }

          rawOutput = await result.output;
        } catch (streamErr) {
          if (request.signal.aborted) {
            throw streamErr;
          }
          console.warn("[intake/chat] streamText failed, retrying via generateText:", describeSafeError(streamErr));
          const fallbackResult = await generateText({
            model: google(modelName),
            system: systemPrompt,
            messages: llmMessages,
            output: Output.object({ schema: aiIntakeLlmRawOutputSchema }),
            temperature: 0.1,
            maxOutputTokens: 2048,
            maxRetries: 2,
            abortSignal: request.signal,
          });
          rawOutput = fallbackResult.output;
        }

        const normalizedRaw = normalizeAiIntakeLlmOutput(rawOutput);
        const validatedOutput = aiIntakeLlmOutputSchema.safeParse(normalizedRaw);
        if (!validatedOutput.success) {
          console.error(
            "[intake/chat] Normalized LLM output failed strict validation:",
            validatedOutput.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
          );
          const fallbackPolicy = evaluateIntakePolicy({
            rawUserTexts,
            locale,
            aiUnavailable: true,
          });
          controller.enqueue(
            encodeNdjson({
              type: "error",
              errorCode: "ai_unavailable",
              message: "Received an invalid AI response. Please continue in Fill Manually mode.",
              fallbackToManual: true,
              policy: fallbackPolicy,
            }),
          );
          return;
        }

        const output = validatedOutput.data;
        const policy = evaluateIntakePolicy({
          rawUserTexts,
          locale,
          confidence: output.confidence,
          llmFlaggedSensitive: output.suggestedSensitivity,
        });

        // Enforce maximum 4 questions hard limit server-side regardless of model output.
        const reachedLimit = questionCount >= MAX_AI_QUESTIONS;
        const readyForDraft = reachedLimit || output.readyForDraft || !output.nextQuestion;
        const shouldRequestLocation =
          Boolean(output.requestLocation) &&
          !locationAlreadyShared &&
          !currentDraft?.location?.trim() &&
          !output.extractedDraft.location?.trim();

        if (shouldRequestLocation) {
          controller.enqueue(
            encodeNdjson(buildRequestLocationToolEvent(output.requestLocationReason)),
          );
        }

        const greetingOnly = (images?.length ?? 0) === 0 && isGreetingOnlyConversation(rawUserTexts);
        const filteredReplies =
          readyForDraft || greetingOnly || policy.emergency
            ? []
            : filterAllowedQuickReplies(output.quickReplies);

        const normalizedPayload: AiTurnPayload = {
          assistantMessage: output.assistantMessage.trim(),
          nextQuestion: readyForDraft ? null : (output.nextQuestion?.trim() ?? null),
          activeStep: readyForDraft ? "review" : output.activeStep,
          skippedSteps: Array.from(new Set(output.skippedSteps)),
          quickReplies: filteredReplies,
          readyForDraft,
          extractedDraft: cleanExtractedDraft(
            output.extractedDraft,
            policy.minimumPriority,
            rawUserTexts,
            activeCategoryIds,
            knownTalukaSet,
          ),
          confidence: output.confidence,
          reasoningSummary: output.reasoningSummary.trim(),
          requestLocation: shouldRequestLocation,
          requestLocationReason: shouldRequestLocation ? output.requestLocationReason : null,
        };

        void emitLangfuseSpan({
          traceId: crypto.randomUUID(),
          name: "intake.chat",
          type: "generation",
          startTimeMs: turnStartMs,
          endTimeMs: Date.now(),
          model: modelName,
          sensitive: policy.emergency || policy.needsHumanReview,
          input: {
            locale,
            messageCount: messages.length,
            questionCount,
            attachedFileCount: attachedFileCount ?? 0,
          },
          output: {
            activeStep: normalizedPayload.activeStep,
            readyForDraft: normalizedPayload.readyForDraft,
            confidence: normalizedPayload.confidence,
            needsHumanReview: policy.needsHumanReview,
            emergency: policy.emergency,
          },
          metadata: { locale, emergency: policy.emergency, confidence: normalizedPayload.confidence },
        });

        controller.enqueue(
          encodeNdjson({
            type: "done",
            data: normalizedPayload,
            policy,
            authTodo: false,
          }),
        );
      } catch (err) {
        if (request.signal.aborted) {
          return;
        }
        console.error("[intake/chat] AI request failed:", describeSafeError(err));
        const rateLimited = isUpstreamRateLimitError(err);
        const fallbackPolicy = evaluateIntakePolicy({
          rawUserTexts,
          locale,
          aiUnavailable: true,
        });
        controller.enqueue(
          encodeNdjson({
            type: "error",
            errorCode: rateLimited ? "rate_limited" : "ai_unavailable",
            message: rateLimited
              ? "Too many AI requests right now. Please wait a moment or continue in Fill Manually mode."
              : "AI assistant is temporarily unavailable. Please continue in Fill Manually mode.",
            fallbackToManual: true,
            policy: fallbackPolicy,
          }),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "X-RateLimit-Limit": String(rate.limit),
      "X-RateLimit-Remaining": String(rate.remaining),
    },
  });
}
