import { requireAuth } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, sanitizeRouteId, secureJson } from "@/backend/security/apiGuard";
import { markCitizenNotificationReadForUser } from "@/backend/services/notificationOutboxService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const limited = checkRateLimit(request, "citizen-notifications-read", 60, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    return secureJson({ error: "Invalid notification ID." }, 400);
  }

  try {
    const result = await markCitizenNotificationReadForUser({
      id: safeId,
      uid: auth.user.uid,
      email: auth.user.email,
      emailVerified: auth.user.emailVerified,
      isOfficer: auth.user.role === "OFFICER",
    });
    if (result === "not_found") {
      return secureJson({ error: "Notification not found." }, 404);
    }
    if (result === "forbidden") {
      return secureJson({ error: "Forbidden." }, 403);
    }
    return secureJson({ id: safeId, read: true }, 200);
  } catch (err) {
    console.error(
      "PATCH /api/notifications/[id]/read failed:",
      err instanceof Error ? err.message : "Unknown",
    );
    return secureJson({ error: "Failed to mark notification as read." }, 500);
  }
}
