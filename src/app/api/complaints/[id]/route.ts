import { isOwnerOrOfficer, requireAuth } from "@/backend/auth/firebaseAuth";
import {
  checkRateLimit,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  deleteComplaintFromDb,
  findComplaintInDb,
  getComplaintOwnership,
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
      return secureJson(
        { error: "Forbidden. You may only view your own complaints." },
        403,
      );
    }

    const complaint = await findComplaintInDb(owner.id);
    if (!complaint) {
      return secureJson({ error: "Complaint not found" }, 404);
    }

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

    if (!isOwnerOrOfficer(auth.user, owner.submittedByUid, owner.submittedByEmail)) {
      return secureJson(
        { error: "Forbidden. You may only delete your own complaints." },
        403,
      );
    }

    const result = await deleteComplaintFromDb(owner.id);
    if (!result.deleted) {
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
