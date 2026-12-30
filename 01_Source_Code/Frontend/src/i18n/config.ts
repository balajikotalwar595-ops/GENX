import en from "./messages/en.json";
import hi from "./messages/hi.json";
import mr from "./messages/mr.json";

export const SUPPORTED_LOCALES = ["en", "hi", "mr"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_STORAGE_KEY = "nextciv-locale";

export type Messages = typeof en;

// TypeScript enforces exact key parity across all three dictionaries.
export const MESSAGES: Record<Locale, Messages> = {
  en,
  hi: hi satisfies Messages,
  mr: mr satisfies Messages,
};

export interface LocaleOption {
  code: Locale;
  nativeLabel: string;
  englishName: string;
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { code: "en", nativeLabel: "English", englishName: "English" },
  { code: "hi", nativeLabel: "हिंदी", englishName: "Hindi" },
  { code: "mr", nativeLabel: "मराठी", englishName: "Marathi" },
] as const;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "hi" || value === "mr";
}
