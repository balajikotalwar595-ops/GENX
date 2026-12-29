"use client";

import { Globe2, Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/theme/ThemeProvider";
import { LOCALE_OPTIONS, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/format";

export default function SettingsClient() {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const { locale, setLocale, t } = useI18n();

  // System first to reflect the first-visit default.
  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    description: string;
    Icon: typeof Sun;
  }> = [
    {
      value: "system",
      label: t("settings.themeSystemTitle"),
      description: t("settings.themeSystemDesc"),
      Icon: Monitor,
    },
    {
      value: "light",
      label: t("settings.themeLightTitle"),
      description: t("settings.themeLightDesc"),
      Icon: Sun,
    },
    {
      value: "dark",
      label: t("settings.themeDarkTitle"),
      description: t("settings.themeDarkDesc"),
      Icon: Moon,
    },
  ];

  const localeDesc = (code: Locale): string => {
    if (code === "hi") return t("settings.hindiDesc");
    if (code === "mr") return t("settings.marathiDesc");
    return t("settings.englishDesc");
  };

  return (
    <div className="space-y-6">
      {/* Appearance */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="border-b border-border-subtle pb-4">
          <h3 className="text-base font-semibold text-fg">{t("settings.appearanceTitle")}</h3>
          <p className="mt-0.5 text-xs text-fg-muted">
            {t("settings.appearanceDesc", {
              theme: resolvedTheme === "dark" ? t("common.themeDark") : t("common.themeLight"),
            })}
            {preference === "system" ? ` ${t("settings.appearanceSystemNote")}` : ""}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {themeOptions.map(({ value, label, description, Icon }) => {
            const active = preference === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setPreference(value)}
                aria-pressed={active}
                className={cn(
                  "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                  active
                    ? "border-brand-600 bg-accent-soft ring-1 ring-brand-500/30"
                    : "border-border-subtle bg-surface-elevated/50 hover:border-border-strong hover:bg-surface-elevated",
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-lg",
                    active
                      ? "bg-brand-600 text-white"
                      : "bg-surface text-fg-secondary ring-1 ring-border-subtle",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="mt-3 text-sm font-semibold text-fg">{label}</span>
                <span className="mt-1 text-xs leading-relaxed text-fg-muted">{description}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Language */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
        <div className="border-b border-border-subtle pb-4">
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-info-text" aria-hidden="true" />
            <h3 className="text-base font-semibold text-fg">{t("settings.languageTitle")}</h3>
          </div>
          <p className="mt-0.5 text-xs text-fg-muted">{t("settings.languageDesc")}</p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {LOCALE_OPTIONS.map(({ code, nativeLabel }) => {
            const active = locale === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setLocale(code)}
                aria-pressed={active}
                lang={code}
                className={cn(
                  "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                  active
                    ? "border-brand-600 bg-accent-soft ring-1 ring-brand-500/30"
                    : "border-border-subtle bg-surface-elevated/50 hover:border-border-strong hover:bg-surface-elevated",
                )}
              >
                <span
                  className={cn(
                    "inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase",
                    active
                      ? "bg-brand-600 text-white"
                      : "bg-surface text-fg-secondary ring-1 ring-border-subtle",
                  )}
                >
                  {code}
                </span>
                <span className="mt-3 text-base font-semibold text-fg">{nativeLabel}</span>
                <span className="mt-1 text-xs leading-relaxed text-fg-muted">
                  {localeDesc(code)}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
