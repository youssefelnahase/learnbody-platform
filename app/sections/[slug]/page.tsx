import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n";
import { getCoursesList, getPublicSettings } from "@/lib/data/catalog";
import { CourseCard } from "@/components/CourseCard";
import { CATEGORIES, type CategorySlug } from "@/lib/types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getServerLocale();
  const t = getDictionary(locale);
  const cat = CATEGORIES.find((c) => c.slug === slug);
  if (!cat) return { title: "Section not found" };

  return {
    title: t.categories[cat.slug],
    alternates: buildAlternates(`/sections/${cat.slug}`, locale),
  };
}

export default async function SectionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cat = CATEGORIES.find((c) => c.slug === slug);
  if (!cat) notFound();

  const [locale, settings] = await Promise.all([getServerLocale(), getPublicSettings()]);
  const t = getDictionary(locale);
  const courses = await getCoursesList({
    category: slug as CategorySlug,
    includeAdminDrafts: false,
  });
  const prefix = locale === "ar" ? "/ar" : "";

  return (
    <div className="bg-[#F5F0E8]/40 min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="flex items-center gap-3">
          <span
            className="h-12 w-12 rounded-full flex items-center justify-center text-lg font-extrabold"
            style={{ backgroundColor: `${cat.color}26`, color: cat.color }}
          >
            {locale === "ar" ? cat.letterAr : cat.letterEn}
          </span>
          <div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640]">
              {t.categories[cat.slug]}
            </h1>
            <p className="text-xs sm:text-sm text-[#5A6B7C] font-latin">
              {courses.length}{" "}
              {courses.length === 1
                ? locale === "ar"
                  ? "موضوع"
                  : "topic"
                : locale === "ar"
                  ? "موضوع"
                  : "topics"}{" "}
              •{" "}
              <Link href={`${prefix}/modules`} className="text-[#0284C7] hover:underline">
                {t.home.browseAllCourses}
              </Link>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} paymentsEnabled={settings.paymentsEnabled} />
          ))}
        </div>
      </div>
    </div>
  );
}
