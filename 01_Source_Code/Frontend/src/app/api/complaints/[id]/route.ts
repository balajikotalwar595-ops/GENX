import {
  isOwnerOrOfficer,
  isOwnerStrict,
  requireAuth,
} from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  deleteComplaintFromDb,
  findComplaintInDb,
  getComplaintOwnership,
  stripSubmitterPiiForNonOwner,
} from "@/backend/services/complaintService";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const limited = checkRateLimit(request, "complaints-get", 120, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const safeId = sanitizeRouteId(id);
    if (!safeId) {
      return secureJson({ error: "Invalid complaint ID format." }, 400);
    }

    const owner = await getComplaintOwnership(safeId);
    if (!owner) {
      return secureJson({ error: "Complaint not found" }, 404);
    }

    if (!isOwnerOrOfficer(auth.user, owner.submittedByUid, owner.submittedByEmail)) {
      // Return 404 (never 403) to non-owners so foreign complaint IDs cannot be enumerated.
      return secureJson({ error: "Complaint not found" }, 404);
    }

    const strictOwner = isOwnerStrict(
      auth.user,
      owner.submittedByUid,
      owner.submittedByEmail,
    );
    const rawComplaint = await findComplaintInDb(owner.id, {
      maskSensitiveForNonOwner: !strictOwner,
    });
    if (!rawComplaint) {
      return secureJson({ error: "Complaint not found" }, 404);
    }

    const complaint = stripSubmitterPiiForNonOwner(rawComplaint, strictOwner);

    return secureJson(
      {
        complaint:
          auth.user.role === "OFFICER"
            ? complaint
            : { ...complaint, relatedIds: [] },
      },
      200,
    );
  } catch (error) {
    console.error("GET /api/complaints/[id] failed:", error);
    return secureJson(
      { error: "Failed to fetch complaint from PostgreSQL." },
      500,
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const limited = checkRateLimit(request, "complaints-delete", 30, 60_000);
  if (limited) return limited;

  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const safeId = sanitizeRouteId(id);
    if (!safeId) {
      return secureJson({ error: "Invalid complaint ID format." }, 400);
    }

    const owner = await getComplaintOwnership(safeId);
    if (!owner) {
      return secureJson({ error: "Complaint not found" }, 404);
    }

    if (!isOwnerStrict(auth.user, owner.submittedByUid, owner.submittedByEmail)) {
      // Return 404 (never 403) to non-owners; only the submitting citizen may delete/withdraw.
      return secureJson({ error: "Complaint not found" }, 404);
    }

    const result = await deleteComplaintFromDb(owner.id);
    if (!result.deleted && !result.withdrawn) {
      return secureJson({ error: "Complaint not found" }, 404);
    }

    return secureJson(result, 200);
  } catch (error) {
    console.error("DELETE /api/complaints/[id] failed:", error);
    return secureJson(
      { error: "Failed to delete complaint from PostgreSQL." },
      500,
    );
  }
}
