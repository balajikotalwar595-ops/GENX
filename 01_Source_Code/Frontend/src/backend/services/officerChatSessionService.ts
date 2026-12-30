import { getPrisma } from "@/backend/database/prisma";
import { stripControlChars } from "@/backend/security/apiGuard";
import type { Prisma } from "@/generated/prisma/client";
import type { OfficerChatMessage } from "@/backend/validators/officerAssistant";

export interface StoredOfficerChatSessionSummary {
  id: string;
  title: string;
  activeCaseId: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredOfficerChatSession extends StoredOfficerChatSessionSummary {
  messages: OfficerChatMessage[];
}

export function deriveOfficerSessionTitle(
  messages: readonly OfficerChatMessage[],
  fallback = "New conversation",
): string {
  const firstUser = messages.find((m) => m.role === "user" && m.content.trim().length > 0);
  if (!firstUser) return fallback;
  const cleaned = stripControlChars(firstUser.content).replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.length > 64 ? `${cleaned.slice(0, 61)}...` : cleaned;
}

function mapSummary(row: {
  id: string;
  title: string;
  activeCaseId: string | null;
  messagesJson: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): StoredOfficerChatSessionSummary {
  return {
    id: row.id,
    title: row.title,
    activeCaseId: row.activeCaseId,
    messageCount: Array.isArray(row.messagesJson) ? row.messagesJson.length : 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapFull(row: {
  id: string;
  title: string;
  activeCaseId: string | null;
  messagesJson: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): StoredOfficerChatSession {
  return {
    ...mapSummary(row),
    messages: Array.isArray(row.messagesJson)
      ? (row.messagesJson as unknown as OfficerChatMessage[])
      : [],
  };
}

export async function listOfficerChatSessions(
  officerUid: string,
): Promise<StoredOfficerChatSessionSummary[]> {
  const prisma = getPrisma();
  const rows = await prisma.officerChatSession.findMany({
    where: { officerUid },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 60,
  });
  return rows.map(mapSummary);
}

/**
 * Strict ownership lookup: returns null for both missing sessions AND sessions owned by another officer.
 * API handlers return 404 (never 403) to avoid revealing foreign session IDs.
 */
export async function getOwnedOfficerChatSession(
  id: string,
  officerUid: string,
): Promise<StoredOfficerChatSession | null> {
  const prisma = getPrisma();
  const row = await prisma.officerChatSession.findUnique({ where: { id } });
  if (!row || row.officerUid !== officerUid) return null;
  return mapFull(row);
}

export async function upsertOwnedOfficerChatSession(params: {
  id: string;
  officerUid: string;
  title?: string;
  activeCaseId?: string | null;
  messages: OfficerChatMessage[];
}): Promise<StoredOfficerChatSession | null> {
  const prisma = getPrisma();
  const existing = await prisma.officerChatSession.findUnique({
    where: { id: params.id },
    select: { id: true, officerUid: true, title: true },
  });

  // Never allow one officer to overwrite or hijack another officer's session ID.
  if (existing && existing.officerUid !== params.officerUid) {
    return null;
  }

  const nextTitle =
    (params.title ? stripControlChars(params.title).trim().slice(0, 120) : "") ||
    (existing?.title && existing.title.trim() ? existing.title : "") ||
    deriveOfficerSessionTitle(params.messages);

  const messagesJson = params.messages as unknown as Prisma.InputJsonValue;

  const row = await prisma.officerChatSession.upsert({
    where: { id: params.id },
    create: {
      id: params.id,
      officerUid: params.officerUid,
      title: nextTitle,
      activeCaseId: params.activeCaseId ?? null,
      messagesJson,
    },
    update: {
      title: nextTitle,
      activeCaseId: params.activeCaseId !== undefined ? params.activeCaseId : undefined,
      messagesJson,
    },
  });

  return mapFull(row);
}

export async function renameOwnedOfficerChatSession(params: {
  id: string;
  officerUid: string;
  title: string;
}): Promise<StoredOfficerChatSessionSummary | null> {
  const prisma = getPrisma();
  const existing = await prisma.officerChatSession.findUnique({
    where: { id: params.id },
    select: { id: true, officerUid: true },
  });
  if (!existing || existing.officerUid !== params.officerUid) return null;

  const cleanTitle = stripControlChars(params.title).trim().slice(0, 120);
  if (!cleanTitle) return null;

  const updated = await prisma.officerChatSession.update({
    where: { id: params.id },
    data: { title: cleanTitle },
  });
  return mapSummary(updated);
}

export async function deleteOwnedOfficerChatSession(
  id: string,
  officerUid: string,
): Promise<boolean> {
  const prisma = getPrisma();
  const deleted = await prisma.officerChatSession.deleteMany({
    where: { id, officerUid },
  });
  return deleted.count > 0;
}
