import { requireAuth } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";
import { listCitizenNotificationsForUser } from "@/backend/services/notificationOutboxService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "citizen-notifications-list", 120, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const notifications = await listCitizenNotificationsForUser({
      uid: auth.user.uid,
      email: auth.user.email,
      emailVerified: auth.user.emailVerified,
    });
    const unreadCount = notifications.filter((n) => !n.read).length;
    return secureJson({ notifications, unreadCount }, 200);
  } catch (err) {
    console.error("GET /api/notifications failed:", err instanceof Error ? err.message : "Unknown");
    return secureJson({ error: "Failed to load notifications." }, 500);
  }
}
