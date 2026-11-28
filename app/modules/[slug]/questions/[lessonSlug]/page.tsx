import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary, pickLocalized } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth-guards";
import { getLessonQuestionsPage } from "@/lib/data/catalog";
import { QuestionsQuiz } from "@/components/QuestionsQuiz";

/**
 * v3 Phase 2 — lesson questions page:
 * /modules/<module-slug>/questions/<lesson-slug>
 *
 * The student picks one of three modes before starting (show all
 * answers / exam / study). Module owners see the whole bank; everyone
 * else sees only the is_free_preview questions (1 per lesson today)
 * and is told the rest unlock with the module.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; lessonSlug: string }>;
}): Promise<Metadata> {
  const { slug, lessonSlug } = await params;
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  const t = getDictionary(locale);
  const data = await getLessonQuestionsPage(
    slug,
    lessonSlug,
    user?.id ?? null,
    Boolean(user?.role)
  );

  if (!data) {
    return { title: t.questions.title };
  }

  const lessonTitle =
    locale === "ar" && data.lesson.title_ar ? data.lesson.title_ar : data.lesson.title_en;
  return {
    title: `${t.questions.bankTitle} — ${lessonTitle}`,
    description: `${t.questions.bankTitle}: ${lessonTitle}`,
    alternates: buildAlternates(`/modules/${slug}/questions/${lessonSlug}`, locale),
  };
}

export default async function LessonQuestionsPage({
  params,
}: {
  params: Promise<{ slug: string; lessonSlug: string }>;
}) {
  const { slug, lessonSlug } = await params;
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  const data = await getLessonQuestionsPage(
    slug,
    lessonSlug,
    user?.id ?? null,
    Boolean(user?.role)
  );

  if (!data) {
    notFound();
  }

  const lessonTitle = pickLocalized(locale, data.lesson.title_en, data.lesson.title_ar).text;

  return (
    <div className="bg-[#FFFFFF] min-h-screen pb-16">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-6">
        {/* v3 §12 — a fully-free lesson's whole bank is open to everyone. */}
        {data.isFullyFree && (
          <p className="mb-4">
            <span className="inline-flex items-center rounded-full bg-[#10B981]/15 px-3 py-1 text-xs font-bold text-[#047857]">
              {getDictionary(locale).access.freeBadge}
            </span>{" "}
            <span className="text-xs font-semibold text-[#5A6B7C]">
              {getDictionary(locale).access.freeLessonNote}
            </span>
          </p>
        )}
        <QuestionsQuiz
          lessonTitle={lessonTitle}
          courseId={data.course.id}
          lessonId={data.lesson.id}
          questions={data.questions}
          totalCount={data.totalCount}
          hasAccess={data.hasAccess}
          isLoggedIn={Boolean(user)}
          backHref={`/modules/${data.course.slug}?lesson=${encodeURIComponent(data.lesson.slug)}`}
        />
      </div>
    </div>
  );
}
