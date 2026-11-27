import React from "react";
import type { Metadata } from "next";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getCoursesList, getPublicSettings } from "@/lib/data/catalog";
import { CourseCard } from "@/components/CourseCard";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "نتائج البحث" : "Search results",
    alternates: buildAlternates("/search", locale),
  };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const [locale, settings] = await Promise.all([getServerLocale(), getPublicSettings()]);
  const courses = await getCoursesList({
    query: q,
    includeAdminDrafts: false,
  });

  return (
    <div className="bg-white min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2640]">
            {locale === "ar" ? `نتائج البحث: "${q}"` : `Search results for "${q}"`}
          </h1>
          <p className="text-sm text-[#5A6B7C] mt-1 font-latin">
            {courses.length} {locale === "ar" ? "نتيجة" : "results"}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} paymentsEnabled={settings.paymentsEnabled} />
          ))}
        </div>

        {courses.length === 0 && (
          <div className="lb-card border border-slate-100 p-10 text-center text-sm text-[#5A6B7C]">
            {locale === "ar"
              ? "لم نجد مواضيع مطابقة. جرّب البحث بكلمة مثل Physiology أو Sensation أو القلب."
              : "No matching topics found. Try Physiology, Sensation, Heart, or Pharmacology."}
          </div>
        )}
      </div>
    </div>
  );
}
