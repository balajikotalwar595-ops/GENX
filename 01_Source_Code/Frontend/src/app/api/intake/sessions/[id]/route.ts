import { z } from "zod";
import { isOwnerStrict, requireAuth } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  safeParseJson,
  sanitizeRouteId,
  secureJson,
  stripControlChars,
} from "@/backend/security/apiGuard";
import {
  deleteAiChatSessionFromDb,
  getAiChatSessionOwner,
  renameAiChatSessionInDb,
} from "@/backend/services/intakeSessionService";

export const dynamic = "force-dynamic";

const renameSessionSchema = z
  .object({
    title: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .pipe(z.string().min(1, "Title cannot be empty.").max(120)),
  })
  .strict();

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const limited = checkRateLimit(request, "intake-sessions-rename", 60, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid chat session ID." }, 400);
  }

  const parsedBody = await safeParseJson(request, 8 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  try {
    const parsed = renameSessionSchema.safeParse(parsedBody.data);
    if (!parsed.success) {
      return secureJson(
        { error: "Invalid chat title.", details: parsed.error.flatten().fieldErrors },
        400,
      );
    }

    const owner = await getAiChatSessionOwner(safeId);
    if (!owner) {
      return secureJson({ error: "Chat session not found." }, 404);
    }
    if (!isOwnerStrict(auth.user, owner.userUid, owner.userEmail)) {
      return secureJson(
        { error: "Forbidden. You may only rename your own chat sessions." },
        403,
      );
    }

    const session = await renameAiChatSessionInDb(safeId, parsed.data.title);
    if (!session) {
      return secureJson({ error: "Chat session not found." }, 404);
    }

    return secureJson({ session }, 200);
  } catch (error) {
    console.error("PATCH /api/intake/sessions/[id] failed:", error);
    return secureJson({ error: "Failed to rename AI chat session." }, 500);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const limited = checkRateLimit(request, "intake-sessions-delete", 40, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const safeId = sanitizeRouteId(id);
    if (!safeId) {
      return secureJson({ error: "Invalid chat session ID." }, 400);
    }

    const owner = await getAiChatSessionOwner(safeId);
    if (!owner) {
      return secureJson({ error: "Chat session not found." }, 404);
    }
    if (!isOwnerStrict(auth.user, owner.userUid, owner.userEmail)) {
      return secureJson(
        { error: "Forbidden. You may only delete your own chat sessions." },
        403,
      );
    }

    const deleted = await deleteAiChatSessionFromDb(safeId);
    if (!deleted) {
      return secureJson({ error: "Chat session not found." }, 404);
    }

    return secureJson({ deleted: true, id: safeId }, 200);
  } catch (error) {
    console.error("DELETE /api/intake/sessions/[id] failed:", error);
    return secureJson(
      { error: "Failed to delete AI chat session." },
      500,
    );
  }
}
