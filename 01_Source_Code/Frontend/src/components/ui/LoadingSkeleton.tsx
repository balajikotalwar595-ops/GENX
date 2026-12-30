"use client";

import { useI18n } from "@/i18n/provider";

export function PageLoadingSkeleton() {
  const { t } = useI18n();

  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label={t("common.loading")}>
      <div className="space-y-2">
        <div className="h-3 w-24 rounded bg-surface-subtle" />
        <div className="h-8 w-64 max-w-full rounded-lg bg-surface-subtle" />
        <div className="h-4 w-96 max-w-full rounded bg-surface-subtle" />
      </div>

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="rounded-2xl border border-border-subtle bg-surface p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="h-3.5 w-24 rounded bg-surface-subtle" />
                <div className="h-8 w-12 rounded bg-surface-subtle" />
              </div>
              <div className="h-11 w-11 rounded-xl bg-surface-subtle" />
            </div>
            <div className="mt-4 h-1.5 w-full rounded-full bg-surface-subtle" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-border-subtle bg-surface p-5">
        <div className="h-5 w-40 rounded bg-surface-subtle" />
        <div className="mt-4 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-12 w-full rounded-lg bg-surface-elevated" />
          ))}
        </div>
      </div>
    </div>
  );
}
