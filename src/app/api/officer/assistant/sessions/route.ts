import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, safeParseJson, secureJson } from "@/backend/security/apiGuard";
import {
  listOfficerChatSessions,
  upsertOwnedOfficerChatSession,
} from "@/backend/services/officerChatSessionService";
import { officerSessionUpsertSchema } from "@/backend/validators/officerAssistant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-assistant-sessions-list",
    120,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  try {
    const sessions = await listOfficerChatSessions(auth.user.uid);
    return secureJson({ sessions }, 200);
  } catch (err) {
    console.error(
      "GET /api/officer/assistant/sessions failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to load officer chat history." }, 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-assistant-sessions-save",
    60,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  const parsedBody = await safeParseJson(request, 512 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = officerSessionUpsertSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson(
      {
        error: "Invalid officer chat session payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  try {
    const session = await upsertOwnedOfficerChatSession({
      id: parsed.data.id,
      officerUid: auth.user.uid,
      title: parsed.data.title,
      activeCaseId: parsed.data.activeCaseId,
      messages: parsed.data.messages,
    });
    // Return 404 (never 403) when another officer owns this session ID.
    if (!session) {
      return secureJson({ error: "Chat session not found." }, 404);
    }
    return secureJson({ session }, 200);
  } catch (err) {
    console.error(
      "POST /api/officer/assistant/sessions failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to save officer chat session." }, 500);
  }
}
