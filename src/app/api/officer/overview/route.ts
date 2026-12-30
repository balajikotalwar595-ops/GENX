import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";
import {
  buildOfficerAlerts,
  buildOfficerNotifications,
  buildSlaRecords,
  getOfficerGrievancesFromDb,
} from "@/backend/services/officerService";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "officer-overview", 120, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  try {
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
