import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getVerifiedServerSession,
  isOwnerOrOfficer,
  isOwnerStrict,
} from "@/backend/auth/firebaseAuth";
import { sanitizeRouteId } from "@/backend/security/apiGuard";
import DashboardShell from "@/components/dashboard/DashboardShell";
import ComplaintDetailView from "@/components/citizen/ComplaintDetailView";
import {
  findComplaintInDb,
  getComplaintOwnership,
  stripSubmitterPiiForNonOwner,
} from "@/backend/services/complaintService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Complaint Details",
};

export default async function CitizenComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getVerifiedServerSession();
  if (!session) {
    notFound();
  }

  const { id } = await params;
  const safeId = sanitizeRouteId(id);
  if (!safeId) {
    notFound();
  }

  const owner = await getComplaintOwnership(safeId);
  if (!owner) {
    notFound();
  }

  if (!isOwnerOrOfficer(session, owner.submittedByUid, owner.submittedByEmail)) {
    notFound();
  }

  const strictOwner = isOwnerStrict(session, owner.submittedByUid, owner.submittedByEmail);
  const rawComplaint = await findComplaintInDb(owner.id, {
    maskSensitiveForNonOwner: !strictOwner,
  });
  if (!rawComplaint) {
    notFound();
  }

  const complaint = stripSubmitterPiiForNonOwner(rawComplaint, strictOwner);

  return (
    <DashboardShell
      pageTitleKey="pages.complaintDetail"
      pageTitleVars={{ id: complaint.id }}
      activeKey="complaints"
    >
      <ComplaintDetailView complaint={complaint} />
    </DashboardShell>
  );
}
