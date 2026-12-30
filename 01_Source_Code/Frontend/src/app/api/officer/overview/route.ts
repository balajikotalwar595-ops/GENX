import { NextRequest } from "next/server";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";
import {
  buildOfficerAlerts,
  buildOfficerNotifications,
  buildSlaRecords,
  getOfficerGrievancesFromDb,
  getOfficerGrievancesPageFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const limited = checkRateLimit(
    request,
    "officer-overview",
    120,
    60_000,
    `uid:${auth.user.uid}`,
  );
  if (limited) return limited;

  try {
    const cursor = request.nextUrl.searchParams.get("cursor");
    const rawLimit = request.nextUrl.searchParams.get("limit");
    if (cursor !== null || rawLimit !== null) {
      const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 50;
      const limit = Number.isFinite(parsedLimit) ? Math.max(1, Math.min(100, parsedLimit)) : 50;
      const page = await getOfficerGrievancesPageFromDb({ cursor, limit });
      return secureJson(page, 200);
    }

    const { grievances, incidents, rawRows } = await getOfficerGrievancesFromDb();
    const slaRecords = buildSlaRecords(rawRows);
    const alerts = buildOfficerAlerts(grievances, slaRecords);
    const notifications = buildOfficerNotifications(grievances, slaRecords);
    return secureJson({ grievances, incidents, alerts, notifications }, 200);
  } catch (error) {
    console.error("GET /api/officer/overview failed:", error);
    return secureJson(
      { error: "Failed to load officer overview from PostgreSQL." },
      500,
    );
  }
}
