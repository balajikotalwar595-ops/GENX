import { checkDatabaseConnection } from "@/backend/database/prisma";
import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "health-db", 30, 60_000);
  if (limited) return limited;

  try {
    const status = await checkDatabaseConnection();
    return secureJson({ connected: status.connected, serverTime: status.serverTime }, 200);
  } catch (error) {
    console.error("GET /api/health/db failed:", error);
    return secureJson(
      {
        connected: false,
        error: "Database connection unavailable.",
      },
      503,
    );
  }
}
