import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getVerifiedServerSession } from "@/backend/auth/firebaseAuth";
import OfficerAccessDenied from "@/components/officer/OfficerAccessDenied";

export const dynamic = "force-dynamic";

export default async function OfficerLayout({ children }: { children: ReactNode }) {
  const session = await getVerifiedServerSession();

  if (!session) {
    redirect("/login?from=officer");
  }

  if (session.role !== "OFFICER") {
    return (
      <OfficerAccessDenied
        email={session.email}
        emailVerified={session.emailVerified}
      />
    );
  }

  return <>{children}</>;
}
