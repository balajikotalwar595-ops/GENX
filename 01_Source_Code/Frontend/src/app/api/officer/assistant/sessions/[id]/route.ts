import { requireOfficer } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  deleteOwnedOfficerChatSession,
  getOwnedOfficerChatSession,
  renameOwnedOfficerChatSession,
} from "@/backend/services/officerChatSessionService";
import { officerSessionRenameSchema } from "@/backend/validators/officerAssistant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-assistant-session-get",
    120,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid chat session ID." }, 400);
  }

  try {
    const session = await getOwnedOfficerChatSession(safeId, auth.user.uid);
    if (!session) {
      return secureJson({ error: "Chat session not found." }, 404);
    }
    return secureJson({ session }, 200);
  } catch (err) {
    console.error(
      "GET /api/officer/assistant/sessions/[id] failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to load chat session." }, 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-assistant-session-rename",
    60,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid chat session ID." }, 400);
  }

  const parsedBody = await safeParseJson(request, 8 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = officerSessionRenameSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson({ error: "Invalid chat title." }, 400);
  }

  try {
    const session = await renameOwnedOfficerChatSession({
      id: safeId,
      officerUid: auth.user.uid,
      title: parsed.data.title,
    });
    if (!session) {
      return secureJson({ error: "Chat session not found." }, 404);
    }
    return secureJson({ session }, 200);
  } catch (err) {
    console.error(
      "PATCH /api/officer/assistant/sessions/[id] failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to rename chat session." }, 500);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-assistant-session-delete",
    40,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid chat session ID." }, 400);
  }

  try {
    const deleted = await deleteOwnedOfficerChatSession(safeId, auth.user.uid);
    if (!deleted) {
      return secureJson({ error: "Chat session not found." }, 404);
    }
    return secureJson({ deleted: true, id: safeId }, 200);
  } catch (err) {
    console.error(
      "DELETE /api/officer/assistant/sessions/[id] failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to delete chat session." }, 500);
  }
}
