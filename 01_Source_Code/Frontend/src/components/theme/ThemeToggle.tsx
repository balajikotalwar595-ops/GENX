"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import { useTheme } from "./ThemeProvider";

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export default function ThemeToggle({ className, showLabel = false }: ThemeToggleProps) {
  const { preference, resolvedTheme, mounted, toggleTheme } = useTheme();
  const { t } = useI18n();
  const isDark = resolvedTheme === "dark";
  const isSystem = mounted && preference === "system";

  const label = isSystem
    ? isDark
      ? t("common.switchToLightSystem")
      : t("common.switchToDarkSystem")
    : isDark
      ? t("common.switchToLight")
      : t("common.switchToDark");

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        "relative inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 text-sm font-medium text-fg-secondary transition-colors hover:border-border-strong hover:bg-surface-elevated hover:text-fg",
        showLabel ? "px-3" : "w-10",
        className,
      )}
      aria-label={label}
      title={label}
    >
      <Sun className="h-4 w-4 text-warning-solid dark:hidden" aria-hidden="true" />
      <Moon className="hidden h-4 w-4 text-info-text dark:block" aria-hidden="true" />
      {isSystem && (
        <span
          className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-brand-500"
          aria-hidden="true"
        />
      )}
      {showLabel && (
        <>
          <span className="dark:hidden">
            {isSystem ? t("common.systemThemeIndicator") : t("common.themeLight")}
          </span>
          <span className="hidden dark:inline">
            {isSystem ? t("common.systemThemeIndicator") : t("common.themeDark")}
          </span>
        </>
      )}
    </button>
  );
}
