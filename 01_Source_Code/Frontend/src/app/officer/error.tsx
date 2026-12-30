"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export default function OfficerErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    console.error("[officer] Route error boundary caught error:", error.digest ?? "unknown");
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-app-bg px-4 py-12 text-fg">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-card sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning-soft text-warning-text">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-serif text-xl font-bold text-fg">
          {t("officerError.title")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
          {t("officerError.description")}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t("officerError.retryBtn")}
          </button>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-xl border border-border-subtle bg-surface-elevated px-4 text-sm font-medium text-fg transition-colors hover:bg-surface-subtle"
          >
            {t("common.backToDashboard")}
          </Link>
        </div>
      </div>
    </main>
  );
}
