import {
  checkRateLimit,
  sanitizeRouteId,
  secureJson,
} from "@/backend/security/apiGuard";
import {
  deleteComplaintFromDb,
  findComplaintInDb,
} from "@/backend/services/complaintService";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const limited = checkRateLimit(request, "complaints-get", 120, 60_000);
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const safeId = sanitizeRouteId(id);
    if (!safeId) {
      return secureJson({ error: "Invalid complaint ID format." }, 400);
    }

    const complaint = await findComplaintInDb(safeId);
    if (!complaint) {
      return secureJson({ error: "Complaint not found" }, 404);
    }

    return secureJson({ complaint }, 200);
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

  try {
    const { id } = await context.params;
    const safeId = sanitizeRouteId(id);
    if (!safeId) {
      return secureJson({ error: "Invalid complaint ID format." }, 400);
    }

    const result = await deleteComplaintFromDb(safeId);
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
