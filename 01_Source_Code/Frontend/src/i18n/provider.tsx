"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_STORAGE_KEY,
  MESSAGES,
  type Locale,
  type Messages,
} from "./config";
import type { ComplaintCategory, ComplaintPriority, ComplaintStatus } from "@/types/dashboard";

type TranslationVars = Record<string, string | number>;

function getByPath(obj: unknown, path: string): string | undefined {
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}

interface I18nContextValue {
  locale: Locale;
  messages: Messages;
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: TranslationVars) => string;
  tStatus: (status: ComplaintStatus) => string;
  tPriority: (priority: ComplaintPriority) => string;
  tCategory: (category: ComplaintCategory) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function applyLocaleToDocument(locale: Locale): void {
  const root = document.documentElement;
  root.lang = locale;
  root.setAttribute("data-locale", locale);
  root.removeAttribute("data-locale-pending");
}

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(raw)) return raw;
  } catch {
    // Ignore storage access errors.
  }
  return DEFAULT_LOCALE;
}

export default function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  // Sync synchronously before paint after hydration so returning hi/mr users never see an English flash.
  useLayoutEffect(() => {
    const stored = readStoredLocale();
    setLocaleState(stored);
    applyLocaleToDocument(stored);
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
    applyLocaleToDocument(next);
  }, []);

  const messages = MESSAGES[locale];

  const t = useCallback(
    (key: string, vars?: TranslationVars): string => {
      const value = getByPath(messages, key) ?? getByPath(MESSAGES.en, key) ?? key;
      return interpolate(value, vars);
    },
    [messages],
  );

  const tStatus = useCallback(
    (status: ComplaintStatus): string => {
      switch (status) {
        case "Pending":
          return messages.status.pending;
        case "In Progress":
          return messages.status.inProgress;
        case "Resolved":
          return messages.status.resolved;
        case "Rejected":
          return messages.status.rejected;
        case "Withdrawn":
          return messages.status.withdrawn;
      }
    },
    [messages],
  );

  const tPriority = useCallback(
    (priority: ComplaintPriority): string => {
      switch (priority) {
        case "Low":
          return messages.priority.low;
        case "Medium":
          return messages.priority.medium;
        case "High":
          return messages.priority.high;
        case "Critical":
          return messages.priority.critical;
      }
    },
    [messages],
  );

  const tCategory = useCallback(
    (category: ComplaintCategory): string => {
      switch (category) {
        case "Roads & Infrastructure":
          return messages.categories.roads;
        case "Water Supply":
          return messages.categories.water;
        case "Sanitation":
          return messages.categories.sanitation;
        case "Electricity":
          return messages.categories.electricity;
        case "Public Safety":
          return messages.categories.safety;
        case "Parks & Environment":
          return messages.categories.parks;
      }
    },
    [messages],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, messages, setLocale, t, tStatus, tPriority, tCategory }),
    [locale, messages, setLocale, t, tStatus, tPriority, tCategory],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within a LanguageProvider");
  }
  return ctx;
}
