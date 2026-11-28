import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth-guards";
import { getCoursesList, getPublicSettings } from "@/lib/data/catalog";
import { CheckoutForm } from "@/app/checkout/CheckoutForm";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "إتمام الدفع" : "Checkout",
    alternates: buildAlternates("/checkout", locale),
  };
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; courses?: string }>;
}) {
  const params = await searchParams;
  const [locale, user, settings] = await Promise.all([
    getServerLocale(),
    getCurrentUser(),
    getPublicSettings(),
  ]);

  // Keep the requested courses in the login redirect so the buyer lands
  // back on the same checkout after signing in.
  const requested =
    (params.courses ?? params.course ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .join(",");
  const checkoutUrl = requested ? `/checkout?courses=${encodeURIComponent(requested)}` : "/checkout";

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(checkoutUrl)}`);
  }

  const slugs = requested.split(",").filter(Boolean);
  const allCourses = await getCoursesList({ includeAdminDrafts: false });
  // Only published courses can be bought (coming_soon goes to the waitlist).
  const courses = allCourses
    .filter((c) => slugs.includes(c.slug) && c.status === "published")
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      title_en: c.title_en,
      title_ar: c.title_ar,
      price_egp: c.price_egp,
    }));
  // Keep the order the buyer selected them in.
  courses.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));

  const isAr = locale === "ar";

  return (
    <div className="bg-[#F5F0E8] min-h-screen py-14 px-4 pb-24">
      <div className="mx-auto max-w-3xl">
        {courses.length === 0 ? (
          <div className="lb-card p-8 text-center space-y-4">
            <h1 className="text-2xl font-extrabold text-[#0F2640]">
              {isAr ? "مفيش كورسات مختارة" : "No courses selected"}
            </h1>
            <p className="text-sm text-[#5A6B7C]">
              {isAr
                ? "اختار كورس من صفحة الكورسات عشان تشتريه."
                : "Choose a course from the courses page to buy it."}
            </p>
            <Link
              href={isAr ? "/ar/courses" : "/courses"}
              className="lb-btn-gold h-11 px-6 text-sm inline-flex items-center justify-center"
            >
              {isAr ? "رجوع للكورسات" : "Back to courses"}
            </Link>
          </div>
        ) : (
          <CheckoutForm
            courses={courses}
            vodafoneCashNumber={settings.vodafoneCashNumber}
            instapayNumber={settings.instapayNumber}
          />
        )}
      </div>
    </div>
  );
}
