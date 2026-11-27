import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary, pickLocalized } from "@/lib/i18n";
import { getLearningPaths } from "@/lib/data/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "مسارات التعلّم" : "Learning Paths",
    alternates: buildAlternates("/learning-paths", locale),
  };
}

export default async function LearningPathsPage() {
  const locale = await getServerLocale();
  const t = getDictionary(locale);
  const paths = await getLearningPaths(false);
  const prefix = locale === "ar" ? "/ar" : "";

  return (
    <div className="bg-white min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640]">
            {t.home.learningPathsTitle}
          </h1>
          <p className="text-sm sm:text-base text-[#5A6B7C]">{t.home.learningPathsSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {paths.map((lp) => {
            const title = pickLocalized(locale, lp.title_en, lp.title_ar);
            const desc = pickLocalized(locale, lp.description_en, lp.description_ar);
            return (
              <Link
                key={lp.id}
                href={`${prefix}/learning-paths/${lp.slug}`}
                className="rounded-[20px] bg-[#1B3A5C] text-white p-6 shadow-[0_8px_24px_rgba(15,38,64,0.14)] hover:bg-[#0F2640] transition flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="h-10 w-10 rounded-xl bg-[#38BDF8] text-[#0F2640] font-extrabold flex items-center justify-center font-latin">
                      {lp.title_en.charAt(0)}
                    </span>
                    <span className="rounded-full bg-white/10 px-3 py-0.5 text-xs font-semibold text-[#C9A84C]">
                      {lp.status === "published" ? t.nav.learningPaths : t.course.comingSoon}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold">{title.text}</h2>
                  <p className="text-sm text-[#B8C6D4] leading-relaxed">{desc.text}</p>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <p className="text-xs text-[#B8C6D4] font-latin">
                    {lp.course_ids.length}{" "}
                    {lp.course_ids.length === 1
                      ? locale === "ar"
                        ? "كورس"
                        : "course"
                      : locale === "ar"
                        ? "كورس"
                        : "courses"}{" "}
                    • {lp.total_hours}h
                  </p>
                  <span className="text-xs font-bold text-[#38BDF8] inline-block">
                    {t.home.viewPath}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
