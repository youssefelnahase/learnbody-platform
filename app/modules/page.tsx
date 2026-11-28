import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n";
import { getCoursesList, getPublicSettings } from "@/lib/data/catalog";
import { getCurrentUser } from "@/lib/auth-guards";
import { CourseCard } from "@/components/CourseCard";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "الموديولات الطبية" : "Modules",
    alternates: buildAlternates("/modules", locale),
  };
}

/**
 * v3 module catalog. Lists MODULES (courses-table rows). A module spans
 * subjects, so there is NO subject-category filter here — only text
 * search and level.
 */
export default async function ModulesPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; q?: string }>;
}) {
  const params = await searchParams;
  const [locale, settings, user] = await Promise.all([
    getServerLocale(),
    getPublicSettings(),
    getCurrentUser(),
  ]);
  const t = getDictionary(locale);

  let modules = await getCoursesList({
    query: params.q,
    includeAdminDrafts: false,
  });

  if (params.level && ["beginner", "intermediate", "advanced"].includes(params.level)) {
    modules = modules.filter((c) => c.level === params.level);
  }

  const prefix = locale === "ar" ? "/ar" : "";

  return (
    <div className="bg-white min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640]">
            {t.module.modules}
          </h1>
          <p className="text-sm text-[#5A6B7C]">{t.home.comingSoonNotice}</p>
        </div>

        {/* Level Filter */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["beginner", "intermediate", "advanced"] as const).map((lvl) => (
            <Link
              key={lvl}
              href={`${prefix}/modules?${new URLSearchParams({
                ...(params.q ? { q: params.q } : {}),
                level: params.level === lvl ? "" : lvl,
              }).toString()}`}
              className={`h-8 px-3 rounded-full inline-flex items-center font-semibold ${
                params.level === lvl
                  ? "bg-[#C9A84C] text-[#0F2640]"
                  : "bg-[#F5F0E8] text-[#1B3A5C]"
              }`}
            >
              {t.levels[lvl]}
            </Link>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {modules.map((module) => (
            <CourseCard
              key={module.id}
              course={module}
              paymentsEnabled={settings.paymentsEnabled}
              isLoggedIn={Boolean(user)}
            />
          ))}
        </div>

        {modules.length === 0 && (
          <div className="lb-card border border-slate-100 p-10 text-center text-sm text-[#5A6B7C]">
            {locale === "ar" ? "لا توجد موديولات مطابقة لبحثك." : "No matching modules found."}
          </div>
        )}
      </div>
    </div>
  );
}
