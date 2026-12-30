import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, secureJson } from "@/backend/security/apiGuard";
import { runProactiveSlaSweep } from "@/backend/services/predictiveSlaService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "officer-sla-sweep", 10, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  try {
    const result = await runProactiveSlaSweep({
      actor: auth.user.email ?? auth.user.uid,
    });
    return secureJson(result, 200);
  } catch (err) {
    console.error("POST /api/officer/sla/sweep failed:", err instanceof Error ? err.message : "Unknown");
    return secureJson({ error: "Proactive SLA sweep failed." }, 500);
  }
}
