import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DashboardShell from "@/components/dashboard/DashboardShell";
import ComplaintDetailView from "@/components/citizen/ComplaintDetailView";
import { getComplaintDetailById } from "@/data/dashboard";

export const metadata: Metadata = {
  title: "Complaint Details",
};

export default async function CitizenComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const complaint = getComplaintDetailById(id);

  if (!complaint) {
    notFound();
  }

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
