import Link from "next/link";
import { ShieldAlert, ArrowLeft, LogIn } from "lucide-react";

interface OfficerAccessDeniedProps {
  email: string | null;
  emailVerified: boolean;
}

export default function OfficerAccessDenied({
  email,
  emailVerified,
}: OfficerAccessDeniedProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app-bg px-4 py-12 text-fg">
      <div className="w-full max-w-md rounded-2xl border border-danger-ring bg-surface p-6 text-center shadow-card sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger-text">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-fg">Officer Access Denied</h1>
        <p className="mt-2 text-sm text-fg-secondary">
          {email
            ? `Your signed-in account (${email}) is not authorized on the server-side officer allowlist.`
            : "This account is not authorized on the server-side officer allowlist."}
        </p>
        {!emailVerified && email ? (
          <p className="mt-2 rounded-xl border border-warning-ring bg-warning-soft px-3 py-2 text-xs text-warning-text">
            Email verification is also required before officer permissions can be granted.
          </p>
        ) : null}
        <p className="mt-3 text-xs text-fg-muted">
          An administrator must add your verified email to{" "}
          <code className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px]">
            OFFICER_ALLOWED_EMAILS
          </code>{" "}
          on the server.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 text-sm font-medium text-fg transition-colors hover:bg-surface-elevated"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Citizen Portal
          </Link>
          <Link
            href="/login?from=officer"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Switch Account
          </Link>
        </div>
      </div>
    </div>
  );
}
