import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n";
import { getCoursesList, getPublicSettings } from "@/lib/data/catalog";
import { CourseCard } from "@/components/CourseCard";
import { CATEGORIES, type CategorySlug } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "الكورسات والمواضيع الطبية" : "Courses & Medical Topics",
    alternates: buildAlternates("/courses", locale),
  };
}

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; level?: string; q?: string }>;
}) {
  const params = await searchParams;
  const [locale, settings] = await Promise.all([getServerLocale(), getPublicSettings()]);
  const t = getDictionary(locale);

  const selectedCat = CATEGORIES.some((c) => c.slug === params.category)
    ? (params.category as CategorySlug)
    : "all";

  let courses = await getCoursesList({
    category: selectedCat,
    query: params.q,
    includeAdminDrafts: false,
  });

  if (params.level && ["beginner", "intermediate", "advanced"].includes(params.level)) {
    courses = courses.filter((c) => c.level === params.level);
  }

  const prefix = locale === "ar" ? "/ar" : "";

  return (
    <div className="bg-white min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640]">
            {t.home.popularCourses}
          </h1>
          <p className="text-sm text-[#5A6B7C]">{t.home.comingSoonNotice}</p>
        </div>

        {/* Category + Level Filters */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <Link
              href={`${prefix}/courses`}
              className={`h-9 px-4 rounded-full text-xs font-bold inline-flex items-center ${
                selectedCat === "all"
                  ? "bg-[#0F2640] text-white"
                  : "border border-slate-200 text-[#1B3A5C]"
              }`}
            >
              {t.home.all}
            </Link>
            {CATEGORIES.map((cat) => (
              <Link
                key={cat.slug}
                href={`${prefix}/courses?category=${cat.slug}`}
                className={`h-9 px-4 rounded-full text-xs font-bold inline-flex items-center whitespace-nowrap ${
                  selectedCat === cat.slug
                    ? "bg-[#0F2640] text-white"
                    : "border border-slate-200 text-[#1B3A5C]"
                }`}
              >
                {t.categories[cat.slug]}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            {(["beginner", "intermediate", "advanced"] as const).map((lvl) => (
              <Link
                key={lvl}
                href={`${prefix}/courses?${new URLSearchParams({
                  ...(selectedCat !== "all" ? { category: selectedCat } : {}),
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {courses.map((course) => (
            <CourseCard key={course.id} course={course} paymentsEnabled={settings.paymentsEnabled} />
          ))}
        </div>

        {courses.length === 0 && (
          <div className="lb-card border border-slate-100 p-10 text-center text-sm text-[#5A6B7C]">
            {locale === "ar" ? "لا توجد مواضيع مطابقة لبحثك." : "No matching courses found."}
          </div>
        )}
      </div>
    </div>
  );
}
