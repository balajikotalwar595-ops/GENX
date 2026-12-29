import type { Locale } from "@/i18n/config";

const MONTHS: Record<Locale, readonly string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  hi: ["जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुल", "अग", "सित", "अक्टू", "नव", "दिस"],
  mr: ["जाने", "फेब्रु", "मार्च", "एप्रि", "मे", "जून", "जुलै", "ऑग", "सप्टें", "ऑक्टो", "नोव्हें", "डिसें"],
};

/**
 * Formats an ISO date string (YYYY-MM-DD) or full ISO timestamp deterministically
 * (no timezone/runtime-locale mismatch between server and client).
 */
export function formatDate(isoDate: string, locale: Locale = "en"): string {
  const datePart = isoDate.split("T")[0] ?? isoDate;
  const [year, month, day] = datePart.split("-").map(Number);
  if (!year || !month || !day || month < 1 || month > 12 || day < 1 || day > 31) {
    return isoDate;
  }
  const months = MONTHS[locale] ?? MONTHS.en;
  return `${day} ${months[month - 1]} ${year}`;
}

/** Joins conditional class names. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** Formats byte sizes into concise human-readable labels. */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
