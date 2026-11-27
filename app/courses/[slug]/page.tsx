import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth-guards";
import { getCourseDetailBySlug, getPublicSettings } from "@/lib/data/catalog";
import { CourseWorkspace } from "@/components/CourseWorkspace";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  const detail = await getCourseDetailBySlug(slug, user?.id ?? null, Boolean(user?.role));

  if (!detail) {
    return { title: "Course not found" };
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
    alternates: buildAlternates(`/courses/${detail.course.slug}`, locale),
  };
}

export default async function CourseDetailPage({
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
  const detail = await getCourseDetailBySlug(slug, user?.id ?? null, Boolean(user?.role), lesson);

  if (!detail) {
    notFound();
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
    </>
  );
}
