import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth-guards";
import { getCourseDetailBySlug, getPublicSettings } from "@/lib/data/catalog";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { CourseWorkspace } from "@/components/CourseWorkspace";
import { FinalExamSection } from "@/components/FinalExamSection";
import type { Certificate } from "@/lib/types";

/**
 * v3 module page: /modules/<module-slug>[?lesson=<lesson-slug>].
 * The module overview (its subjects with their lessons, buy button and
 * lesson workspace) is the existing CourseWorkspace — a `courses` row IS
 * a module in v3, so the same detail loader serves it. Lesson selection
 * uses the ?lesson=<slug> query param.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  const detail = await getCourseDetailBySlug(slug, user?.id ?? null, Boolean(user?.role));

  if (!detail) {
    return { title: "Module not found" };
  }

  const title =
    locale === "ar" && detail.course.title_ar
      ? detail.course.title_ar
      : detail.course.title_en;
  const description =
    locale === "ar" && detail.course.description_ar
      ? detail.course.description_ar
      : detail.course.description_en;

  return {
    title,
    description,
    alternates: buildAlternates(`/modules/${detail.course.slug}`, locale),
  };
}

export default async function ModuleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { slug } = await params;
  const { lesson } = await searchParams;
  const [locale, user, settings] = await Promise.all([
    getServerLocale(),
    getCurrentUser(),
    getPublicSettings(),
  ]);
  const t = getDictionary(locale);
  const detail = await getCourseDetailBySlug(slug, user?.id ?? null, Boolean(user?.role), lesson);

  if (!detail) {
    notFound();
  }

  // v3 Phase 3 — final-exam status for this module: lesson completion
  // (the 90% gate) and the student's certificate, if already earned.
  // The certificates table may not exist yet if migration 006 was not
  // applied — a missing table returns an error, not a throw, so the
  // page still renders with "no certificate".
  const allLessons = detail.modules.flatMap((m) => m.lessons);
  const totalLessons = allLessons.length;
  const completedLessons = allLessons.filter(
    (l) => detail.progressByLesson[l.id]?.completed
  ).length;
  let certificate: Certificate | null = null;
  if (user) {
    const admin = createAdminSupabaseClient();
    const certRes = await admin
      .from("certificates")
      .select("*")
      .eq("user_id", user.id)
      .eq("module_id", detail.course.id)
      .maybeSingle();
    certificate = certRes.error ? null : ((certRes.data as Certificate | null) ?? null);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: locale === "ar" && detail.course.title_ar ? detail.course.title_ar : detail.course.title_en,
    description:
      locale === "ar" && detail.course.description_ar
        ? detail.course.description_ar
        : detail.course.description_en,
    provider: {
      "@type": "Organization",
      name: "LearnBody",
      sameAs: "https://learn.elnahas.pp.ua",
    },
    offers: {
      "@type": "Offer",
      price: detail.course.price_egp,
      priceCurrency: "EGP",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <CourseWorkspace detail={detail} user={user} paymentsEnabled={settings.paymentsEnabled} />

      {/* Final exam — v3 Phase 3: locked until 90% of lessons are
          complete, then "Take the final exam"; once passed, the
          certificate with download. */}
      <FinalExamSection
        t={t}
        locale={locale}
        moduleSlug={detail.course.slug}
        totalLessons={totalLessons}
        completedLessons={completedLessons}
        hasAccess={detail.hasAccess}
        isLoggedIn={Boolean(user)}
        certificateId={certificate?.id ?? null}
        certificateIssuedAt={certificate?.issued_at ?? null}
      />
    </>
  );
}
