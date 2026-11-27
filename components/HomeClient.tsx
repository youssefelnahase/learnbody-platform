"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Heart,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { EcgLine } from "@/components/EcgLine";
import { CourseCard } from "@/components/CourseCard";
import { useI18n } from "@/components/I18nProvider";
import { pickLocalized } from "@/lib/i18n";
import { CATEGORIES, type CategorySlug, type CourseReview, type LearningPath } from "@/lib/types";
import type { CourseCardData } from "@/lib/data/catalog";

interface ContinueItem {
  courseSlug: string;
  courseTitleEn: string;
  courseTitleAr: string | null;
  category: CategorySlug;
  pct: number;
}

export function HomeClient({
  courses,
  paths,
  reviews,
  continueItem,
  totalStudents,
  isLoggedIn,
  liveVideoSlug,
  paymentsEnabled,
}: {
  courses: CourseCardData[];
  paths: LearningPath[];
  reviews: CourseReview[];
  continueItem: ContinueItem | null;
  totalStudents: number;
  isLoggedIn: boolean;
  liveVideoSlug: string | null;
  paymentsEnabled: boolean;
}) {
  const { locale, t, localizeHref } = useI18n();
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<CategorySlug | "all">("all");
  const [mobileQuery, setMobileQuery] = useState("");

  const filteredCourses = useMemo(() => {
    const list =
      selectedCategory === "all"
        ? courses
        : courses.filter((c) => c.category === selectedCategory);
    return list.slice(0, 8);
  }, [courses, selectedCategory]);

  const hasLiveVideo = Boolean(liveVideoSlug);
  const heroTargetHref = localizeHref(liveVideoSlug ? `/courses/${liveVideoSlug}` : "/courses");

  const handleMobileSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = mobileQuery.trim();
    router.push(localizeHref(q ? `/search?q=${encodeURIComponent(q)}` : "/courses"));
  };

  return (
    <div className="bg-white">
      {/* 1. Split Hero (Clinical Cream #F5F0E8 matching mockup 06 + mobile 05) */}
      <section className="relative overflow-hidden bg-[#F5F0E8] border-b border-[#E8D5B7]/60">
        <EcgLine
          className="hidden md:block absolute bottom-2 right-0 w-[52%] h-24"
          opacity={0.35}
        />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-5 relative z-10">
            <h1 className="text-3xl sm:text-5xl font-extrabold leading-[1.12] tracking-tight text-[#0F2640]">
              <span className="block">{t.home.heroTitleLine1}</span>
              <span className="block text-[#A8892E]">{t.home.heroTitleLine2}</span>
            </h1>

            <p className="text-sm sm:text-lg text-[#5A6B7C] max-w-xl leading-relaxed">
              {t.home.heroSubtitle}
            </p>

            {/* Mobile search bar inside Hero (matching mockup 05) */}
            <form onSubmit={handleMobileSearch} className="md:hidden relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#C9A84C]" />
              <input
                type="search"
                value={mobileQuery}
                onChange={(e) => setMobileQuery(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                className="w-full h-12 rounded-full bg-white border border-slate-200 pl-11 pr-4 text-sm text-[#1E293B] shadow-sm"
              />
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={localizeHref("/courses")}
                className="lb-btn-gold h-12 px-7 inline-flex items-center justify-center text-sm"
              >
                {t.home.browseCourses}
              </Link>
              <Link
                href={hasLiveVideo ? heroTargetHref : localizeHref("/learning-paths")}
                className="lb-btn-outline-navy h-12 px-6 inline-flex items-center justify-center gap-2 text-sm"
              >
                {hasLiveVideo && <Play className="h-4 w-4 fill-current text-[#38BDF8]" />}
                <span>{hasLiveVideo ? t.home.watchIntro : t.nav.learningPaths}</span>
              </Link>
            </div>

            {/* Real Social Proof ONLY if real students/reviews exist */}
            {totalStudents > 0 && reviews.length > 0 && (
              <div className="flex items-center gap-3 pt-2 text-xs sm:text-sm font-semibold text-[#0F2640]">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="h-4 w-4 fill-[#C9A84C] text-[#C9A84C]" />
                  ))}
                </div>
                <span className="font-latin">
                  {(
                    reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
                  ).toFixed(1)}
                  /5 • {totalStudents}+ learners
                </span>
              </div>
            )}
          </div>

          {/* Right Preview Card (honest state: video preview when playable, curriculum preview otherwise) */}
          <div className="hidden md:block lg:col-span-6 relative z-10">
            <div className="relative mx-auto max-w-lg">
              <Link
                href={heroTargetHref}
                className="block relative aspect-[16/10] rounded-[20px] bg-[#0F2640] shadow-[0_14px_34px_rgba(15,38,64,0.22)] overflow-hidden group"
              >
                <span className="absolute top-4 left-4 rounded-full bg-[#C9A84C] px-3 py-1 text-[11px] font-bold text-[#0F2640] font-latin">
                  {hasLiveVideo ? t.home.introBadge : `${courses.length} ${t.home.stats.topicsLabel}`}
                </span>
                <EcgLine className="absolute bottom-4 inset-x-0 w-full h-16" opacity={0.55} />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <span className="h-16 w-16 rounded-full bg-[#C9A84C] text-[#0F2640] flex items-center justify-center shadow-xl transition-transform group-hover:scale-105">
                    {hasLiveVideo ? (
                      <Play className="h-7 w-7 fill-current ml-0.5" />
                    ) : (
                      <Sparkles className="h-7 w-7" />
                    )}
                  </span>
                  {!hasLiveVideo && (
                    <span className="text-xs font-semibold text-[#B8C6D4]">
                      {t.home.browseCourses}
                    </span>
                  )}
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Stats Strip (El-Nahas Navy #1B3A5C) */}
      <section className="bg-[#1B3A5C] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-white/15 text-center">
          <div className="py-2 px-3">
            <p className="font-latin text-2xl sm:text-3xl font-extrabold text-[#C9A84C]">
              {courses.length}
            </p>
            <p className="text-xs text-[#B8C6D4] mt-0.5">{t.home.stats.topicsLabel}</p>
          </div>
          <div className="py-2 px-3">
            <p className="font-latin text-2xl sm:text-3xl font-extrabold text-[#C9A84C]">
              {CATEGORIES.length}
            </p>
            <p className="text-xs text-[#B8C6D4] mt-0.5">{t.home.stats.specialtiesLabel}</p>
          </div>
          <div className="py-2 px-3">
            <p className="font-latin text-2xl sm:text-3xl font-extrabold text-[#C9A84C]">
              {t.home.stats.duration}
            </p>
            <p className="text-xs text-[#B8C6D4] mt-0.5">{t.home.stats.durationLabel}</p>
          </div>
          <div className="py-2 px-3">
            <p className="font-latin text-2xl sm:text-3xl font-extrabold text-[#C9A84C]">
              {t.home.stats.format}
            </p>
            <p className="text-xs text-[#B8C6D4] mt-0.5">{t.home.stats.formatLabel}</p>
          </div>
        </div>
      </section>

      {/* 3. Continue Learning (Returning Logged-In User) */}
      {continueItem && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2640]">
              {t.home.continueLearning}
            </h2>
            <Link
              href={localizeHref("/my-library")}
              className="text-xs sm:text-sm font-semibold text-[#0284C7] hover:underline"
            >
              {t.home.viewAll}
            </Link>
          </div>

          <div className="lb-card border border-slate-100 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 flex-1 min-w-0">
              <div className="h-14 w-24 rounded-xl bg-[#0F2640] flex items-center justify-center shrink-0">
                <span className="h-8 w-8 rounded-full bg-[#C9A84C] text-[#0F2640] flex items-center justify-center">
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                </span>
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <h3 className="text-base font-bold text-[#0F2640] truncate">
                  {pickLocalized(locale, continueItem.courseTitleEn, continueItem.courseTitleAr).text}
                </h3>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden max-w-sm">
                    <div
                      className="h-full bg-[#10B981]"
                      style={{ width: `${continueItem.pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-[#10B981] font-latin">
                    {continueItem.pct}%
                  </span>
                </div>
              </div>
            </div>

            <Link
              href={localizeHref(`/courses/${continueItem.courseSlug}`)}
              className="lb-btn-gold h-10 px-6 inline-flex items-center justify-center text-xs shrink-0"
            >
              {t.home.resume}
            </Link>
          </div>
        </section>
      )}

      {/* 4. Specialty Sections Row (matching mockup 01 + Section 5) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {CATEGORIES.map((cat) => {
            const count =
              courses.length > 0
                ? courses.filter((c) => c.category === cat.slug).length
                : cat.plannedCount;
            return (
              <Link
                key={cat.slug}
                href={localizeHref(`/sections/${cat.slug}`)}
                className="lb-card border border-slate-100 p-5 flex flex-col items-center text-center gap-2.5 transition hover:-translate-y-1"
              >
                <span
                  className="h-12 w-12 rounded-full flex items-center justify-center text-lg font-extrabold"
                  style={{ backgroundColor: `${cat.color}26`, color: cat.color }}
                >
                  {locale === "ar" ? cat.letterAr : cat.letterEn}
                </span>
                <span className="text-sm font-bold text-[#0F2640]">{t.categories[cat.slug]}</span>
                <span className="text-xs text-[#5A6B7C] font-latin">
                  {count}{" "}
                  {count === 1
                    ? locale === "ar"
                      ? "موضوع"
                      : "topic"
                    : locale === "ar"
                      ? "موضوع"
                      : "topics"}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. Popular Courses & Filter Chips */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2640]">
            {t.home.popularCourses}
          </h2>
          <Link
            href={localizeHref("/courses")}
            className="text-xs sm:text-sm font-semibold text-[#0284C7] hover:underline shrink-0"
          >
            {t.home.browseAllCourses}
          </Link>
        </div>

        {/* Category Filter Chips (scrollable on mobile like mockup 05) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`h-9 px-4 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              selectedCategory === "all"
                ? "bg-[#0F2640] text-white"
                : "bg-white border border-slate-200 text-[#1B3A5C] hover:border-[#1B3A5C]"
            }`}
          >
            {t.home.all}
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`h-9 px-4 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat.slug
                  ? "bg-[#0F2640] text-white"
                  : "bg-white border border-slate-200 text-[#1B3A5C] hover:border-[#1B3A5C]"
              }`}
            >
              {t.categories[cat.slug]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredCourses.map((course) => (
            <CourseCard key={course.id} course={course} paymentsEnabled={paymentsEnabled} />
          ))}
        </div>
      </section>

      {/* 6. Learning Paths (Midnight Navy Cards matching mockup 06) */}
      {paths.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-14 space-y-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2640]">
              {t.home.learningPathsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6B7C] mt-1">{t.home.learningPathsSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {paths.map((lp) => {
              const title = pickLocalized(locale, lp.title_en, lp.title_ar);
              const badgeColor =
                lp.category === "cardiology"
                  ? "#E07A6E"
                  : lp.category === "pharma"
                  ? "#8B5CF6"
                  : "#38BDF8";

              return (
                <Link
                  key={lp.id}
                  href={localizeHref(`/learning-paths/${lp.slug}`)}
                  className="rounded-[18px] bg-[#1B3A5C] text-white p-5 shadow-[0_8px_24px_rgba(15,38,64,0.14)] hover:bg-[#0F2640] transition flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="h-9 w-9 rounded-xl flex items-center justify-center text-sm font-extrabold text-[#0F2640] shrink-0 font-latin"
                      style={{ backgroundColor: badgeColor }}
                    >
                      {lp.title_en.charAt(0)}
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-white">{title.text}</h3>
                      <p className="text-xs text-[#B8C6D4] mt-0.5">
                        {locale === "ar" ? "مسار تعلّم" : "Learning path"}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-xs text-[#B8C6D4] font-latin">
                      {lp.course_ids.length} {locale === "ar" ? "كورس" : "courses"} •{" "}
                      {lp.total_hours}h
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full bg-[#C9A84C] w-0" />
                    </div>
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <span className="text-[#B8C6D4]">{t.course.comingSoon}</span>
                      <span className="font-bold text-[#38BDF8]">{t.home.viewPath}</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. Why LearnBody? */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-14 space-y-6">
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2640]">{t.home.whyTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: ShieldCheck, title: t.home.why1Title, desc: t.home.why1Desc },
            { icon: Sparkles, title: t.home.why2Title, desc: t.home.why2Desc },
            { icon: Play, title: t.home.why3Title, desc: t.home.why3Desc },
            { icon: Heart, title: t.home.why4Title, desc: t.home.why4Desc },
          ].map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div key={idx} className="text-center space-y-2.5 px-2">
                <div className="mx-auto h-11 w-11 rounded-full bg-[#F5F0E8] text-[#A8892E] flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-[#0F2640]">{feat.title}</h3>
                <p className="text-xs text-[#5A6B7C] leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. What learners say — ONLY rendered when real approved reviews exist */}
      {reviews.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-14 space-y-6">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2640]">
            {t.home.whatLearnersSay}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {reviews.slice(0, 3).map((rev) => (
              <div key={rev.id} className="lb-card border border-slate-100 p-5 space-y-3">
                <div className="flex items-center gap-1">
                  {Array.from({ length: rev.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-[#C9A84C] text-[#C9A84C]" />
                  ))}
                </div>
                <p className="text-sm text-[#1E293B] leading-relaxed">“{rev.review_text}”</p>
                <div className="pt-1">
                  <p className="text-xs font-bold text-[#0F2640]">{rev.reviewer_name}</p>
                  {rev.reviewer_subtitle && (
                    <p className="text-[11px] text-[#5A6B7C]">{rev.reviewer_subtitle}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 9. Bottom CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-14">
        <div className="rounded-[20px] bg-[#0F2640] px-6 sm:px-10 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-lg sm:text-2xl font-extrabold text-white">{t.home.ctaTitle}</h2>
            <p className="text-xs sm:text-sm text-[#B8C6D4]">{t.home.ctaSubtitle}</p>
          </div>
          <Link
            href={localizeHref(isLoggedIn ? "/courses" : "/register")}
            className="lb-btn-gold h-12 px-7 inline-flex items-center justify-center text-sm shrink-0"
          >
            {isLoggedIn ? t.home.browseCourses : t.nav.getStarted}
          </Link>
        </div>
      </section>
    </div>
  );
}
