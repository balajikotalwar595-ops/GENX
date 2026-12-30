"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";

interface PageHeaderProps {
  title?: string;
  titleKey?: string;
  description?: string;
  descriptionKey?: string;
  eyebrow?: string;
  eyebrowKey?: string;
  actions?: ReactNode;
  className?: string;
}

export default function PageHeader({
  title,
  titleKey,
  description,
  descriptionKey,
  eyebrow,
  eyebrowKey,
  actions,
  className,
}: PageHeaderProps) {
  const { t } = useI18n();

  const resolvedTitle = title ?? (titleKey ? t(titleKey) : "");
  const resolvedDescription = description ?? (descriptionKey ? t(descriptionKey) : undefined);
  const resolvedEyebrow = eyebrow ?? (eyebrowKey ? t(eyebrowKey) : undefined);

  return (
    <header
      className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}
    >
      <div className="min-w-0 max-w-2xl">
        {resolvedEyebrow && (
          <p className="text-xs font-semibold uppercase tracking-wider text-info-text">
            {resolvedEyebrow}
          </p>
        )}
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
          {resolvedTitle}
        </h2>
        {resolvedDescription && (
          <p className="mt-1.5 text-sm leading-relaxed text-fg-secondary sm:text-[15px]">
            {resolvedDescription}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">{actions}</div>}
    </header>
  );
}
