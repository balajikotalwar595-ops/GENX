import { z } from "zod";
import { stripControlChars } from "@/backend/security/apiGuard";

export const OFFICER_READ_ONLY_TOOLS = [
  "searchSimilarCases",
  "getCaseDetails",
  "getSlaStatus",
  "listOverdueCases",
  "listDuplicateSuggestions",
] as const;

export const OFFICER_ACTION_TOOLS = [
  "sendMockWebhook",
  "escalate",
  "runSlaSweep",
] as const;

export type OfficerReadOnlyToolName = (typeof OFFICER_READ_ONLY_TOOLS)[number];
export type OfficerActionToolName = (typeof OFFICER_ACTION_TOOLS)[number];
export type OfficerAnyToolName = OfficerReadOnlyToolName | OfficerActionToolName;

export const officerToolResultCardSchema = z
  .object({
    toolName: z.string().min(1).max(64),
    allowed: z.boolean(),
    masked: z.boolean().optional(),
    summary: z.string().max(600),
    data: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const officerPendingActionSchema = z
  .object({
    actionId: z.string().min(1).max(80),
    toolName: z.enum(OFFICER_ACTION_TOOLS),
    label: z.string().max(240),
    args: z.record(z.string(), z.unknown()),
    sensitive: z.boolean().default(false),
    status: z.enum(["pending", "executed", "cancelled", "blocked", "failed"]).default("pending"),
    resultSummary: z.string().max(600).optional(),
  })
  .strict();

export const officerChatMessageSchema = z
  .object({
    id: z.string().min(1).max(120),
    role: z.enum(["user", "assistant"]),
    content: z.string().max(6000),
    citedIds: z.array(z.string().max(64)).max(20).optional(),
    withheldSensitive: z.boolean().optional(),
    toolCalls: z.array(officerToolResultCardSchema).max(12).optional(),
    pendingActions: z.array(officerPendingActionSchema).max(8).optional(),
    feedback: z.enum(["like", "dislike"]).nullable().optional(),
    createdAt: z.string().max(64).optional(),
  })
  .strict();

export const officerSessionUpsertSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(4)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid session ID."),
    title: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().min(1).max(120))
      .optional(),
    activeCaseId: z
      .string()
      .trim()
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/)
      .nullable()
      .optional(),
    messages: z.array(officerChatMessageSchema).max(120),
  })
  .strict();

export const officerSessionRenameSchema = z
  .object({
    title: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().min(1, "Title cannot be empty.").max(120)),
  })
  .strict();

export const officerAssistantChatRequestSchema = z
  .object({
    mode: z.enum(["summarize", "chat"]).default("chat"),
    locale: z.enum(["en", "hi", "mr"]).default("en"),
    stream: z.boolean().default(true),
    complaintId: z
      .string()
      .trim()
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
    question: z.string().trim().max(2000).optional(),
    history: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            content: z.string().max(2000),
          })
          .strict(),
      )
      .max(12)
      .default([]),
  })
  .strict();

export const officerConfirmActionSchema = z.discriminatedUnion("toolName", [
  z
    .object({
      toolName: z.literal("sendMockWebhook"),
      args: z
        .object({
          complaintId: z
            .string()
            .trim()
            .min(1)
            .max(64)
            .regex(/^[A-Za-z0-9_-]+$/),
          eventType: z.enum(["DEPARTMENT_ASSIGNED", "SLA_REMINDER", "SLA_ESCALATION"]),
        })
        .strict(),
      traceId: z.string().trim().max(80).optional(),
    })
    .strict(),
  z
    .object({
      toolName: z.literal("escalate"),
      args: z
        .object({
          complaintId: z
            .string()
            .trim()
            .min(1)
            .max(64)
            .regex(/^[A-Za-z0-9_-]+$/),
          reason: z.string().trim().max(240).optional(),
        })
        .strict(),
      traceId: z.string().trim().max(80).optional(),
    })
    .strict(),
  z
    .object({
      toolName: z.literal("runSlaSweep"),
      args: z.object({}).strict().default({}),
      traceId: z.string().trim().max(80).optional(),
    })
    .strict(),
]);

export type OfficerChatMessage = z.infer<typeof officerChatMessageSchema>;
export type OfficerToolResultCard = z.infer<typeof officerToolResultCardSchema>;
export type OfficerPendingAction = z.infer<typeof officerPendingActionSchema>;
