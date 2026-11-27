"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

interface I18nContextValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  t: Dictionary;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  localizeHref: (path: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    setLocaleState(initialLocale);
  }, [initialLocale]);

  useEffect(() => {
    const dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      setLocaleState(next);
      document.documentElement.lang = next;
      document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
      document.cookie = `lb_locale=${next}; path=/; max-age=31536000; samesite=lax`;

      const currentPath = pathname || "/";
      const isAdminRoute = currentPath.startsWith("/admin");

      if (!isAdminRoute && typeof window !== "undefined") {
        const cleanPath = currentPath.replace(/^\/ar(?=\/|$)/, "") || "/";
        const targetPath =
          next === "ar" ? (cleanPath === "/" ? "/ar" : `/ar${cleanPath}`) : cleanPath;
        const nextUrl = `${targetPath}${window.location.search}${window.location.hash}`;
        window.history.replaceState(null, "", nextUrl);
      }

      router.refresh();
    },
    [locale, pathname, router]
  );

  const toggleLocale = useCallback(() => {
    setLocale(locale === "en" ? "ar" : "en");
  }, [locale, setLocale]);

  const localizeHref = useCallback(
    (path: string) => {
      if (!path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) {
        return path;
      }
      const clean = path.replace(/^\/ar(?=\/|$)/, "") || "/";
      if (locale === "ar") {
        return clean === "/" ? "/ar" : `/ar${clean}`;
      }
      return clean;
    },
    [locale]
  );

  const value: I18nContextValue = {
    locale,
    dir: locale === "ar" ? "rtl" : "ltr",
    t: getDictionary(locale),
    setLocale,
    toggleLocale,
    localizeHref,
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
