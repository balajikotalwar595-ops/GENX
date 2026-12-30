import { z } from "zod";
import { requireOfficer } from "@/backend/auth/firebaseAuth";
import { checkRateLimit, safeParseJson, secureJson } from "@/backend/security/apiGuard";
import {
  ALLOWED_INVALID_V3_FILES,
  ALLOWED_POLICY_VERSIONS,
  PolicyValidationError,
  activatePolicyVersion,
  listPolicyOverview,
} from "@/backend/services/policyActivationService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const activateSchema = z
  .object({
    version: z.enum(ALLOWED_POLICY_VERSIONS),
    invalidMasterOverride: z.enum(ALLOWED_INVALID_V3_FILES).optional(),
  })
  .strict();

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "officer-policies-activate", 20, 60_000);
  if (limited) return limited;

  const auth = await requireOfficer(request);
  if (!auth.ok) return auth.response;

  const parsedBody = await safeParseJson(request, 4 * 1024);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = activateSchema.safeParse(parsedBody.data);
  if (!parsed.success) {
    return secureJson(
      { error: "Invalid policy activation payload.", details: parsed.error.flatten().fieldErrors },
      400,
    );
  }

  try {
    const result = await activatePolicyVersion({
      version: parsed.data.version,
      invalidMasterOverride: parsed.data.invalidMasterOverride,
      actor: auth.user.email ?? auth.user.uid,
    });
    return secureJson(result, 200);
  } catch (err) {
    if (err instanceof PolicyValidationError) {
      const overview = await listPolicyOverview().catch(() => null);
      return secureJson(
        {
          ok: false,
          error: err.message,
          errorFile: err.file,
          errorRow: err.row,
          errorField: err.field,
          errorReason: err.reason,
          activeVersionPreserved: overview?.activeVersion ?? null,
        },
        422,
      );
    }
    console.error("POST /api/officer/policies/activate failed:", err instanceof Error ? err.message : "Unknown");
    return secureJson({ error: "Policy activation failed." }, 500);
  }
}
