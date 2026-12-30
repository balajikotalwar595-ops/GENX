"use client";

import { FileQuestion } from "lucide-react";
import Button from "@/components/ui/Button";
import BrandLogo from "@/components/dashboard/BrandLogo";
import { useI18n } from "@/i18n/provider";

export default function NotFoundView() {
  const { t } = useI18n();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-app-bg px-4 py-12 text-center text-fg">
      <BrandLogo subtitleKey="brand.tagline" />
      <span className="mt-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-soft text-warning-text ring-1 ring-warning-ring">
        <FileQuestion className="h-7 w-7" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">{t("notFound.title")}</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-fg-secondary">
        {t("notFound.description")}
      </p>
      <div className="mt-6">
        <Button href="/" variant="primary">
          {t("notFound.citizenBtn")}
        </Button>
      </div>
    </main>
  );
}
