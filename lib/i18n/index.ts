import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import type { Locale } from "@/lib/types";

export type Dictionary = typeof en;

const dictionaries: Record<Locale, Dictionary> = { en, ar };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? en;
}

export function normalizeLocale(value?: string | null): Locale {
  return value === "ar" ? "ar" : "en";
}

export function pickLocalized(
  locale: Locale,
  enValue: string | null | undefined,
  arValue: string | null | undefined
): { text: string; isFallbackEnglish: boolean } {
  if (locale === "ar") {
    if (arValue && arValue.trim().length > 0) {
      return { text: arValue, isFallbackEnglish: false };
    }
    return { text: enValue ?? "", isFallbackEnglish: Boolean(enValue && enValue.trim().length > 0) };
  }
  return { text: enValue ?? arValue ?? "", isFallbackEnglish: false };
}

export function formatDuration(seconds: number, locale: Locale): string {
  if (seconds < 60) {
    return locale === "ar" ? `${seconds} ثانية` : `${seconds} sec`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (seconds < 3600) {
    if (rem === 0) return `${mins}m`;
    return `${mins}m ${rem}s`;
  }
  const hrs = Math.floor(seconds / 3600);
  const remMins = Math.floor((seconds % 3600) / 60);
  return `${hrs}h ${remMins}m`;
}
