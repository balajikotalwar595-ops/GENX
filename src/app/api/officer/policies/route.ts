import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";
import { listPolicyOverview } from "@/backend/services/policyActivationService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "officer-policies-list", 60, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  try {
    const overview = await listPolicyOverview();
    return secureJson(overview, 200);
  } catch (err) {
    console.error("GET /api/officer/policies failed:", err instanceof Error ? err.message : "Unknown");
    return secureJson({ error: "Failed to load policy versions." }, 500);
  }
}
