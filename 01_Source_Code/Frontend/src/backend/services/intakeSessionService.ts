import { getPrisma } from "@/backend/database/prisma";
import { stripControlChars } from "@/backend/security/apiGuard";
import { Prisma } from "@/generated/prisma/client";
import type {
  IntakeChatMessage,
  IntakeDraft,
  IntakeStep,
  ManualFieldsMap,
  PolicyAssessment,
} from "@/types/intake";

export interface StoredAiChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: IntakeChatMessage[];
  draft: IntakeDraft;
  manualFields: ManualFieldsMap;
  activeStep: IntakeStep;
  skippedSteps: Array<"duration" | "impact">;
  questionCount: number;
  draftReady: boolean;
  policy: PolicyAssessment | null;
  confidence: number | null;
}

export interface UpsertAiChatSessionInput {
  id: string;
  title: string;
  userUid?: string;
  userEmail?: string;
  messages: IntakeChatMessage[];
  draft: IntakeDraft;
  manualFields: ManualFieldsMap;
  activeStep: IntakeStep;
  skippedSteps: Array<"duration" | "impact">;
  questionCount: number;
  draftReady: boolean;
  policy: PolicyAssessment | null;
  confidence: number | null;
}

function mapRowToSession(row: {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  messagesJson: Prisma.JsonValue;
  draftJson: Prisma.JsonValue;
  manualFieldsJson: Prisma.JsonValue;
  activeStep: string;
  skippedStepsJson: Prisma.JsonValue;
  questionCount: number;
  draftReady: boolean;
  policyJson: Prisma.JsonValue | null;
  confidence: number | null;
}): StoredAiChatSession {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    messages: Array.isArray(row.messagesJson)
      ? (row.messagesJson as unknown as IntakeChatMessage[])
      : [],
    draft: (row.draftJson ?? {}) as unknown as IntakeDraft,
    manualFields: (row.manualFieldsJson ?? {}) as unknown as ManualFieldsMap,
    activeStep: (row.activeStep as IntakeStep) || "issue",
    skippedSteps: Array.isArray(row.skippedStepsJson)
      ? (row.skippedStepsJson as unknown as Array<"duration" | "impact">)
      : [],
    questionCount: row.questionCount,
    draftReady: row.draftReady,
    policy: (row.policyJson as unknown as PolicyAssessment | null) ?? null,
    confidence: row.confidence ?? null,
  };
}

export async function getAiChatSessionOwner(id: string): Promise<{
  id: string;
  userUid: string | null;
  userEmail: string | null;
} | null> {
  const prisma = getPrisma();
  return prisma.aiChatSession.findUnique({
    where: { id },
    select: { id: true, userUid: true, userEmail: true },
  });
}

export async function listAiChatSessionsFromDb(filter: {
  uid: string;
  email?: string | null;
}): Promise<StoredAiChatSession[]> {
  const prisma = getPrisma();
  const clauses: Array<Record<string, unknown>> = [{ userUid: filter.uid }];
  if (filter.email?.trim()) {
    clauses.push({ userEmail: { equals: filter.email.trim(), mode: "insensitive" } });
  }
  const rows = await prisma.aiChatSession.findMany({
    where: { OR: clauses },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  return rows.map(mapRowToSession);
}

export async function upsertAiChatSessionInDb(
  input: UpsertAiChatSessionInput,
): Promise<StoredAiChatSession> {
  const prisma = getPrisma();
  const cleanTitle = stripControlChars(input.title).trim().slice(0, 120) || "New Chat";

  // Strip any bulky per-turn snapshot fields if present? Keep full valid messages cleanly as JSON.
  const messagesJson = input.messages as unknown as Prisma.InputJsonValue;
  const draftJson = input.draft as unknown as Prisma.InputJsonValue;
  const manualFieldsJson = input.manualFields as unknown as Prisma.InputJsonValue;
  const skippedStepsJson = input.skippedSteps as unknown as Prisma.InputJsonValue;
  const policyJson =
    input.policy !== null
      ? (input.policy as unknown as Prisma.InputJsonValue)
      : Prisma.JsonNull;

  const row = await prisma.aiChatSession.upsert({
    where: { id: input.id },
    create: {
      id: input.id,
      title: cleanTitle,
      userUid: input.userUid?.trim() || null,
      userEmail: input.userEmail?.trim() || null,
      messagesJson,
      draftJson,
      manualFieldsJson,
      activeStep: input.activeStep,
      skippedStepsJson,
      questionCount: input.questionCount,
      draftReady: input.draftReady,
      policyJson,
      confidence: input.confidence,
    },
    update: {
      title: cleanTitle,
      userUid: input.userUid?.trim() || undefined,
      userEmail: input.userEmail?.trim() || undefined,
      messagesJson,
      draftJson,
      manualFieldsJson,
      activeStep: input.activeStep,
      skippedStepsJson,
      questionCount: input.questionCount,
      draftReady: input.draftReady,
      policyJson,
      confidence: input.confidence,
    },
  });

  return mapRowToSession(row);
}

export async function renameAiChatSessionInDb(
  id: string,
  title: string,
): Promise<StoredAiChatSession | null> {
  const prisma = getPrisma();
  const existing = await prisma.aiChatSession.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return null;

  const cleanTitle = stripControlChars(title).trim().slice(0, 120);
  if (!cleanTitle) return null;

  const updated = await prisma.aiChatSession.update({
    where: { id },
    data: { title: cleanTitle },
  });
  return mapRowToSession(updated);
}

export async function deleteAiChatSessionFromDb(id: string): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.aiChatSession.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.aiChatSession.delete({ where: { id } });
  return true;
}
