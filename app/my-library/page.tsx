import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Play } from "lucide-react";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary, pickLocalized } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth-guards";
import { getCoursesList } from "@/lib/data/catalog";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { EcgLine } from "@/components/EcgLine";
import { CertificateDownloadButton } from "@/components/CertificateDownloadButton";
import type { Certificate, LessonProgress } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "مكتبتي" : "My Library",
    alternates: buildAlternates("/my-library", locale),
  };
}

export default async function MyLibraryPage() {
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  if (!user) {
    redirect(locale === "ar" ? "/ar/login?next=/my-library" : "/login?next=/my-library");
  }

  const t = getDictionary(locale);
  const prefix = locale === "ar" ? "/ar" : "";
  const admin = createAdminSupabaseClient();

  // My Library only ever shows publicly visible courses (published +
  // coming_soon). Drafts must never leak to any logged-in user here — not
  // even to admins; drafts live in /admin only.
  const [courses, { data: purchases }, { data: progressRows }, { data: wishlists }, certRes] =
    await Promise.all([
      getCoursesList(),
      admin
        .from("purchases")
        .select("course_id, lesson_id")
        .eq("user_id", user.id)
        .in("status", ["paid", "manual_grant"]),
      admin.from("lesson_progress").select("*").eq("user_id", user.id),
      admin.from("wishlists").select("course_id").eq("user_id", user.id),
      // Migration 006 may not be applied yet — a missing table returns
      // an error, not a throw; treat it as "no certificates yet".
      admin
        .from("certificates")
        .select("*")
        .eq("user_id", user.id)
        .order("issued_at", { ascending: false }),
    ]);

  // v3 Phase 3 — certificates earned by passing module final exams.
  const certificates = (certRes.error ? [] : (certRes.data ?? [])) as Certificate[];
  const courseById = new Map(courses.map((c) => [c.id, c]));

  // Single source of truth for the "topics" total: the visible catalog.
  // (Was a hardcoded 50 — the planned curriculum — which disagreed with the
  // 49 actually visible while drafts are unpublished.)
  const totalTopics = courses.length;

  const ownedCourseIds = new Set(
    (purchases ?? []).map((p) => p.course_id).filter((id): id is string => Boolean(id))
  );
  const wishlistIds = new Set((wishlists ?? []).map((w) => w.course_id));
  const progressList = (progressRows ?? []) as LessonProgress[];

  const ownedCourses = courses.filter((c) => ownedCourseIds.has(c.id));
  const wishlistCourses = courses.filter((c) => wishlistIds.has(c.id));
  const upcomingCourses = courses.filter((c) => !ownedCourseIds.has(c.id)).slice(0, 6);

  const completedTopics = progressList.filter((p) => p.completed).length;
  const totalCorrect = progressList.reduce((sum, p) => sum + p.questions_correct, 0);
  const totalAnswered = progressList.reduce((sum, p) => sum + p.questions_answered, 0);
  const totalCardsReviewed = progressList.reduce((sum, p) => sum + p.flashcards_reviewed, 0);

  return (
    <div className="bg-[#F5F0E8] min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640]">{t.library.title}</h1>
          <p className="text-sm text-[#5A6B7C] mt-1">{t.library.subtitle}</p>
        </div>

        {/* Summary Progress Strip (matching mockup 03) */}
        <div className="lb-card p-6 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-center">
          <div className="py-2">
            <p className="font-latin text-2xl font-extrabold text-[#0F2640]">
              {completedTopics} / {totalTopics}
            </p>
            <p className="text-xs text-[#5A6B7C] mt-1">{t.library.topicsCompleted}</p>
          </div>
          <div className="py-2">
            <p className="font-latin text-2xl font-extrabold text-[#0F2640]">
              {totalCorrect} / {Math.max(totalAnswered, 5)}
            </p>
            <p className="text-xs text-[#5A6B7C] mt-1">{t.library.correctAnswers}</p>
          </div>
          <div className="py-2">
            <p className="font-latin text-2xl font-extrabold text-[#0F2640]">
              {totalCardsReviewed}
            </p>
            <p className="text-xs text-[#5A6B7C] mt-1">{t.library.cardsReviewed}</p>
          </div>
        </div>

        {/* Owned Courses */}
        {ownedCourses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ownedCourses.map((course) => {
              const title = pickLocalized(locale, course.title_en, course.title_ar);
              const prog = progressList.find((p) => p.course_id === course.id);
              const pct = prog
                ? Math.min(
                    100,
                    Math.round(
                      ((prog.questions_answered + prog.flashcards_reviewed) / 11) * 70 +
                        (prog.video_watched_pct / 100) * 30
                    )
                  )
                : 0;

              return (
                <div key={course.id} className="lb-card overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="relative aspect-video bg-[#0F2640] overflow-hidden">
                      <EcgLine className="absolute bottom-2 inset-x-0 w-full h-12" opacity={0.45} />
                      <span className="absolute top-3 left-3 rounded-full bg-[#C9A84C] px-3 py-0.5 text-xs font-bold text-[#0F2640] font-latin">
                        {pct}% {t.library.completeBadge}
                      </span>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="h-12 w-12 rounded-full bg-[#C9A84C] text-[#0F2640] flex items-center justify-center">
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-2">
                      <h2 className="text-lg font-bold text-[#0F2640]">{title.text}</h2>
                      <p className="text-xs text-[#5A6B7C] font-latin">
                        {course.subjectCount} {t.module.subjects} • {course.lessonCount}{" "}
                        {t.module.lessonsCount}
                      </p>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden mt-2">
                        <div className="h-full bg-[#10B981]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    <Link
                      href={`${prefix}/modules/${course.slug}`}
                      className="lb-btn-gold w-full h-11 inline-flex items-center justify-center text-sm"
                    >
                      {t.library.continueLearning}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="lb-card p-8 text-center space-y-3">
            <h2 className="text-lg font-bold text-[#0F2640]">{t.library.emptyTitle}</h2>
            <p className="text-sm text-[#5A6B7C] max-w-md mx-auto">{t.library.emptyDesc}</p>
            <Link
              href={`${prefix}/modules`}
              className="lb-btn-gold inline-flex h-11 px-6 items-center text-sm"
            >
              {t.library.browseCatalog}
            </Link>
          </div>
        )}

        {/* Certificates — earned by passing a module's final exam */}
        {certificates.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-[#0F2640]">{t.library.certificatesTitle}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {certificates.map((cert) => {
                const course = courseById.get(cert.module_id);
                const moduleTitle = course
                  ? pickLocalized(locale, course.title_en, course.title_ar).text
                  : cert.module_id;
                return (
                  <div key={cert.id} className="lb-card p-5 space-y-3 border border-[#E8D5B7]">
                    <span className="h-10 w-10 rounded-full bg-[#0F2640] text-[#C9A84C] flex items-center justify-center text-lg font-extrabold font-latin">
                      L
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-[#0F2640]">{moduleTitle}</h3>
                      <p className="text-xs text-[#5A6B7C] mt-1">
                        {t.library.certificateIssued.replaceAll(
                          "{date}",
                          new Date(cert.issued_at).toLocaleDateString(
                            locale === "ar" ? "ar-EG" : "en-GB",
                            { day: "numeric", month: "long", year: "numeric" }
                          )
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CertificateDownloadButton certificateId={cert.id} />
                      {course && (
                        <Link
                          href={`${prefix}/modules/${course.slug}`}
                          className="lb-btn-outline-navy h-10 px-4 text-xs inline-flex items-center"
                        >
                          {t.library.viewModule}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Saved Wishlist */}
        {wishlistCourses.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-[#0F2640]">{t.library.wishlistTitle}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {wishlistCourses.map((course) => (
                <Link
                  key={course.id}
                  href={`${prefix}/modules/${course.slug}`}
                  className="lb-card p-5 hover:border-[#C9A84C] border border-transparent transition"
                >
                  <p className="text-xs font-bold text-[#0284C7] font-latin">
                    {course.lessonCount} {t.module.lessonsCount}
                  </p>
                  <h3 className="text-base font-bold text-[#0F2640] mt-1">
                    {pickLocalized(locale, course.title_en, course.title_ar).text}
                  </h3>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Upcoming / Catalog Preview */}
        {upcomingCourses.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0F2640]">{t.library.wantMore}</h2>
              <Link
                href={`${prefix}/modules`}
                className="rounded-full bg-[#1B3A5C] px-5 py-2 text-xs font-bold text-white hover:bg-[#0F2640]"
              >
                {t.library.browseCatalog}
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {upcomingCourses.slice(0, 3).map((course) => (
                <Link
                  key={course.id}
                  href={`${prefix}/modules/${course.slug}`}
                  className="lb-card overflow-hidden flex flex-col justify-between"
                >
                  <div className="relative aspect-video bg-[#0F2640]">
                    <EcgLine className="absolute bottom-2 inset-x-0 w-full h-12" opacity={0.4} />
                    <span className="absolute top-3 left-3 rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold text-[#B8C6D4]">
                      {course.status === "coming_soon" ? t.library.comingSoon : t.course.enrollNow}
                    </span>
                  </div>
                  <div className="p-5">
                    <h3 className="text-base font-bold text-[#0F2640]">
                      {pickLocalized(locale, course.title_en, course.title_ar).text}
                    </h3>
                    <p className="text-xs text-[#5A6B7C] mt-1 font-latin">
                      {course.lessonCount} {t.module.lessonsCount}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
