"use client";

import { Landmark } from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface BrandLogoProps {
  subtitle?: boolean;
  subtitleText?: string;
  subtitleKey?: string;
}

export default function BrandLogo({
  subtitle = true,
  subtitleText,
  subtitleKey = "brand.citizenSubtitle",
}: BrandLogoProps) {
  const { t } = useI18n();
  const resolvedSubtitle = subtitleText ?? t(subtitleKey);

  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        <Landmark className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 leading-tight">
        <p className="font-serif text-lg font-bold tracking-tight text-fg">
          NEXT<span className="text-brand-600 dark:text-brand-400">CIV</span>
        </p>
        {subtitle && (
          <p className="truncate text-[11px] font-medium text-fg-muted">{resolvedSubtitle}</p>
        )}
      </div>
    </div>
  );
}
