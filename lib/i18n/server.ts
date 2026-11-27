import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { getPublicConfig } from "@/lib/env";
import { normalizeLocale } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export async function getServerLocale(): Promise<Locale> {
  const headerStore = await headers();
  const fromHeader = headerStore.get("x-lb-locale");
  if (fromHeader === "ar" || fromHeader === "en") {
    return fromHeader;
  }

  const cookieStore = await cookies();
  return normalizeLocale(cookieStore.get("lb_locale")?.value);
}

export function buildAlternates(cleanPath: string, locale: Locale): Metadata["alternates"] {
  const { siteUrl } = getPublicConfig();
  const normalized = cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`;
  const enUrl = `${siteUrl}${normalized === "/" ? "" : normalized}`;
  const arUrl = `${siteUrl}/ar${normalized === "/" ? "" : normalized}`;

  return {
    canonical: locale === "ar" ? arUrl : enUrl,
    languages: {
      en: enUrl,
      ar: arUrl,
      "x-default": enUrl,
    },
  };
}
