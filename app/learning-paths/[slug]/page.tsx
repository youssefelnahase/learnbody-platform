import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary, pickLocalized } from "@/lib/i18n";
import { getCoursesList, getLearningPaths, getPublicSettings } from "@/lib/data/catalog";
import { CourseCard } from "@/components/CourseCard";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getServerLocale();
  const paths = await getLearningPaths(false);
  const pathItem = paths.find((p) => p.slug === slug);
  if (!pathItem) return { title: "Learning Path" };
  return {
    title: pickLocalized(locale, pathItem.title_en, pathItem.title_ar).text,
    alternates: buildAlternates(`/learning-paths/${slug}`, locale),
  };
}

export default async function LearningPathDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [locale, settings] = await Promise.all([getServerLocale(), getPublicSettings()]);
  const [paths, allCourses] = await Promise.all([
    getLearningPaths(false),
    getCoursesList({ includeAdminDrafts: false }),
  ]);

  const pathItem = paths.find((p) => p.slug === slug);
  if (!pathItem) notFound();

  const t = getDictionary(locale);
  const prefix = locale === "ar" ? "/ar" : "";
  const title = pickLocalized(locale, pathItem.title_en, pathItem.title_ar);
  const desc = pickLocalized(locale, pathItem.description_en, pathItem.description_ar);

  const pathCourses = pathItem.course_ids
    .map((id) => allCourses.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="bg-white min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="rounded-[20px] bg-[#0F2640] text-white p-8 space-y-3">
          <Link href={`${prefix}/learning-paths`} className="text-xs text-[#38BDF8] hover:underline">
            ← {t.nav.learningPaths}
          </Link>
          <h1 className="text-2xl sm:text-4xl font-extrabold">{title.text}</h1>
          <p className="text-sm sm:text-base text-[#B8C6D4] max-w-2xl">{desc.text}</p>
          <p className="text-xs text-[#C9A84C] font-bold font-latin">
            {pathCourses.length}{" "}
            {pathCourses.length === 1
              ? locale === "ar"
                ? "كورس"
                : "course"
              : locale === "ar"
                ? "كورس"
                : "courses"}{" "}
            • {pathItem.total_hours}h
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {pathCourses.map((course) => (
            <CourseCard key={course.id} course={course} paymentsEnabled={settings.paymentsEnabled} />
          ))}
        </div>
      </div>
    </div>
  );
}
