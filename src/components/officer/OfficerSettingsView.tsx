"use client";

import { useState } from "react";
import SettingsClient from "@/components/citizen/SettingsClient";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";

export default function OfficerSettingsView() {
  const { t } = useI18n();
  const [highlightOverdue, setHighlightOverdue] = useState<boolean>(true);

  return (
    <div className="space-y-6">
      {/* Reuses the exact shared Appearance (System/Light/Dark) and Language (en/hi/mr) controls */}
      <SettingsClient />

      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="border-b border-border-subtle pb-3">
          <h3 className="text-base font-semibold text-fg">{t("officerOps.settingsPrefsTitle")}</h3>
          <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.settingsPrefsDesc")}</p>
        </div>

        <div className="flex items-start justify-between gap-4 pt-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-fg">{t("officerOps.settingsCompactLabel")}</p>
            <p className="mt-0.5 text-xs text-fg-muted">{t("officerOps.settingsCompactDesc")}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={highlightOverdue}
            onClick={() => setHighlightOverdue((v) => !v)}
            className={cn(
              "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
              highlightOverdue ? "bg-brand-600" : "bg-border-strong",
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                highlightOverdue ? "translate-x-6" : "translate-x-1",
              )}
            />
          </button>
        </div>
      </section>
    </div>
  );
}
