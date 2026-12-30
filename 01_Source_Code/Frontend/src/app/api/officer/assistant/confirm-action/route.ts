import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, safeParseJson, secureJson } from "@/backend/security/apiGuard";
import { executeConfirmedOfficerAction } from "@/backend/services/officerAssistantTools";
import { officerConfirmActionSchema } from "@/backend/validators/officerAssistant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Executes an officer-confirmed operational tool (`sendMockWebhook`, `escalate`, `runSlaSweep`).
 * LLM can ONLY propose these actions as pending UI cards; execution requires an explicit
 * officer click through this protected endpoint. Never closes, rejects, merges, or reassigns.
 */
export async function POST(request: Request) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-assistant-confirm-action",
    20,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  const parsedBody = await safeParseJson(request, 8 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = officerConfirmActionSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson(
      {
        error: "Disallowed or invalid action request. Only sendMockWebhook, escalate, and runSlaSweep are permitted.",
        details: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  try {
    const result = await executeConfirmedOfficerAction({
      toolName: parsed.data.toolName,
      args: parsed.data.args as Record<string, unknown>,
      actor: auth.user.email ?? auth.user.uid,
      traceId: parsed.data.traceId,
    });
    return secureJson(result, 200);
  } catch (err) {
    console.error(
      "POST /api/officer/assistant/confirm-action failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to execute confirmed officer action." }, 500);
  }
}
