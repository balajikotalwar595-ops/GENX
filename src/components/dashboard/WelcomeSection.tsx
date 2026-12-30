"use client";

import { Plus, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import Button from "@/components/ui/Button";
import { useI18n } from "@/i18n/provider";

export default function WelcomeSection() {
  const { t } = useI18n();
  const { user } = useAuth();
  const firstName = user?.displayName?.trim().split(/\s+/)[0];

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 max-w-2xl">
          <span
            className={
              user
                ? "inline-flex items-center gap-1.5 rounded-full border border-accent-ring bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-text"
                : "inline-flex items-center gap-1.5 rounded-full border border-info-ring bg-info-soft px-2.5 py-1 text-xs font-medium text-info-text"
            }
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {user
              ? t("dashboard.signedInBadge", { email: user.email ?? "" })
              : t("dashboard.welcomeBadge")}
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            {firstName
              ? t("dashboard.welcomeBackUser", { name: firstName })
              : t("dashboard.welcomeTitle")}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-secondary sm:text-base">
            {t("dashboard.welcomeDescription")}
          </p>
        </div>

        <Button href="/complaints/new" size="lg" className="w-full sm:w-auto">
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t("dashboard.submitCta")}
        </Button>
      </div>
    </section>
  );
}
