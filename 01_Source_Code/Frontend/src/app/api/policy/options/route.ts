import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";
import { getActivePolicyOptions } from "@/backend/services/policyOptionsService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "policy-options", 120, 60_000);
  if (limited) return limited;

  try {
    const options = await getActivePolicyOptions();
    return secureJson(options, 200);
  } catch (error) {
    console.error(
      "GET /api/policy/options failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return secureJson({ error: "Failed to load active policy options." }, 500);
  }
}
