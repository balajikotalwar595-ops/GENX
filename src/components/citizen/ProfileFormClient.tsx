"use client";

import { ShieldAlert } from "lucide-react";
import Button from "@/components/ui/Button";
import { useI18n } from "@/i18n/provider";

export default function ProfileFormClient() {
  const { t } = useI18n();

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-card sm:p-8">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-info-soft text-info-text ring-1 ring-info-ring">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-fg">{t("profile.noticeTitle")}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-fg-secondary">
            {t("profile.noticeBody")}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <Button href="/" variant="primary">
          {t("profile.returnDashboard")}
        </Button>
      </div>
    </section>
  );
}
