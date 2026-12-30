"use client";

import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";

interface MockDataBannerProps {
  title?: string;
  titleKey?: string;
  message?: string;
  messageKey?: string;
  compact?: boolean;
  className?: string;
}

export default function MockDataBanner({
  title,
  titleKey = "common.prototypePreview",
  message,
  messageKey,
  compact = false,
  className,
}: MockDataBannerProps) {
  const { t } = useI18n();
  const resolvedTitle = title ?? t(titleKey);
  const resolvedMessage = message ?? (messageKey ? t(messageKey) : "");

  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-warning-ring bg-warning-soft text-warning-text",
        compact ? "px-3.5 py-2.5 text-xs" : "px-4 py-3 text-xs sm:text-sm",
        className,
      )}
    >
      <AlertTriangle
        className={cn("mt-0.5 shrink-0 text-warning-solid", compact ? "h-4 w-4" : "h-4 w-4 sm:h-5 sm:w-5")}
        aria-hidden="true"
      />
      <p className="leading-relaxed">
        <span className="font-semibold">{resolvedTitle}:</span> {resolvedMessage}
      </p>
    </div>
  );
}
