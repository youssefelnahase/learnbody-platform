import React from "react";
import type { Metadata } from "next";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth-guards";
import {
  getCoursesList,
  getLearningPaths,
  getPublicSettings,
  getPublishedPlayableCourseSlug,
} from "@/lib/data/catalog";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { HomeClient } from "@/components/HomeClient";
import type { CategorySlug, CourseReview } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title:
      locale === "ar"
        ? "LearnBody — اتعلّم جسمك في 60 ثانية"
        : "LearnBody — Learn your body, in 60 seconds.",
    description:
      locale === "ar"
        ? "دروس طبية أنيميشن قصيرة في 60 ثانية مع ملخصات PDF وأسئلة MCQ وفلاش كاردز."
        : "Short 60-second animated medical lessons, high-yield summary PDFs, MCQs, and flashcards.",
    alternates: buildAlternates("/", locale),
  };
}

export default async function HomePage() {
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);

  const [courses, paths, settings, liveVideoSlug] = await Promise.all([
    getCoursesList({ includeAdminDrafts: false }),
    getLearningPaths(false),
    getPublicSettings(),
    getPublishedPlayableCourseSlug(),
  ]);

  const supabase = await createServerSupabaseClient();
  const { data: approvedReviews } = await supabase
    .from("course_reviews")
    .select("*")
    .eq("is_approved", true)
    .order("created_at", { ascending: false })
    .limit(6);

  let continueItem = null;
  let totalStudents = 0;

  try {
    const admin = createAdminSupabaseClient();
    const { count } = await admin
      .from("purchases")
      .select("user_id", { count: "exact", head: true })
      .in("status", ["paid", "manual_grant"]);
    totalStudents = count ?? 0;

    if (user) {
      const { data: latestProg } = await admin
        .from("lesson_progress")
        .select("course_id, questions_answered, flashcards_reviewed, video_watched_pct")
        .eq("user_id", user.id)
        .order("last_accessed_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestProg) {
        const courseMatch = courses.find((c) => c.id === latestProg.course_id);
        if (courseMatch) {
          const pct = Math.min(
            100,
            Math.round(
              ((latestProg.questions_answered + latestProg.flashcards_reviewed) / 11) * 70 +
                (latestProg.video_watched_pct / 100) * 30
            )
          );
          continueItem = {
            courseSlug: courseMatch.slug,
            courseTitleEn: courseMatch.title_en,
            courseTitleAr: courseMatch.title_ar,
            category: courseMatch.category as CategorySlug,
            pct,
          };
        }
      }
    }
  } catch {
    // Non-fatal fallback
  }

  return (
    <HomeClient
      courses={courses}
      paths={paths}
      reviews={(approvedReviews ?? []) as CourseReview[]}
      continueItem={continueItem}
      totalStudents={totalStudents}
      isLoggedIn={Boolean(user)}
      liveVideoSlug={liveVideoSlug}
      paymentsEnabled={settings.paymentsEnabled}
    />
  );
}
