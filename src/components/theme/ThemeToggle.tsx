import { cn } from "@/lib/format";
import { useI18n } from "@/i18n/provider";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export default function ThemeToggle({ className, showLabel = false }: ThemeToggleProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const isDark = resolvedTheme === "dark";

  const label = isDark ? t("common.switchToLight") : t("common.switchToDark");

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 text-sm font-medium text-fg-secondary transition-colors hover:border-border-strong hover:bg-surface-elevated hover:text-fg",
        showLabel ? "px-3" : "w-10",
        className,
      )}
      aria-label={label}
      title={label}
    >
      <Sun className="h-4 w-4 text-warning-solid dark:hidden" aria-hidden="true" />
      <Moon className="hidden h-4 w-4 text-info-text dark:block" aria-hidden="true" />
      {showLabel && (
        <>
          <span className="dark:hidden">{t("common.themeLight")}</span>
          <span className="hidden dark:inline">{t("common.themeDark")}</span>
        </>
      )}
    </button>
  );
}
