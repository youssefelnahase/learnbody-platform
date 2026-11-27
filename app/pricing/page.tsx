import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Check, Clock } from "lucide-react";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getCoursesList, getPublicSettings } from "@/lib/data/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "الأسعار والخطط" : "Pricing",
    alternates: buildAlternates("/pricing", locale),
  };
}

export default async function PricingPage() {
  const [locale, settings, courses] = await Promise.all([
    getServerLocale(),
    getPublicSettings(),
    getCoursesList({ includeAdminDrafts: false }),
  ]);
  const isAr = locale === "ar";
  const prefix = isAr ? "/ar" : "";

  const discountedCourses = courses.filter(
    (c) => typeof c.old_price_egp === "number" && c.old_price_egp > c.price_egp
  );

  return (
    <div className="bg-[#F5F0E8] min-h-screen py-14 px-4 pb-24">
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0F2640]">
            {isAr ? "أسعار واضحة لكل موضوع طبي" : "Simple, transparent pricing"}
          </h1>
          <p className="text-sm sm:text-base text-[#5A6B7C]">
            {isAr
              ? "شاهد فيديوهات الـ 60 ثانية مجاناً، وادفع مرة واحدة فقط عند رغبتك في فتح حزمة المذاكرة الكاملة."
              : "Watch 60-second animated lessons for free, and unlock complete study packs per topic when ready."}
          </p>
          {!settings.paymentsEnabled && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A84C]/20 px-4 py-1.5 text-xs font-bold text-[#A8892E]">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? "الدفع الإلكتروني قريباً — التسجيل حاليًا عبر قائمة الانتظار"
                  : "Online checkout launching soon — join the waitlist per topic"}
              </span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Free Tier */}
          <div className="lb-card p-8 border border-slate-200 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-[#1B3A5C]">
                {isAr ? "المشاهدة المجانية" : "Free Access"}
              </span>
              <div>
                <p className="text-3xl font-extrabold text-[#0F2640] font-latin">EGP 0</p>
                <p className="text-xs text-[#5A6B7C] mt-1">
                  {isAr ? "متاح دائماً للجميع بدون بطاقة دفع" : "Always free for published topics"}
                </p>
              </div>
              <ul className="space-y-2.5 text-sm text-[#1E293B]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                  <span>
                    {isAr
                      ? "فيديوهات الأنيميشن الطبية (60 ثانية) مجاناً"
                      : "60-second animated medical videos free"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                  <span>
                    {isAr ? "معاينة سؤال مجاني وبطاقة واحدة لكل درس منشور" : "Free preview MCQ & flashcard per published lesson"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                  <span>
                    {isAr
                      ? `متابعة التقدّم عبر ${courses.length} موضوعاً في المنصة`
                      : `Track progress across all ${courses.length} catalog topics`}
                  </span>
                </li>
              </ul>
            </div>

            <Link
              href={`${prefix}/courses`}
              className="lb-btn-outline-navy h-11 w-full inline-flex items-center justify-center text-sm"
            >
              {isAr ? "تصفّح الكورسات" : "Browse courses"}
            </Link>
          </div>

          {/* Study Pack Tier */}
          <div className="rounded-[18px] shadow-[0_10px_28px_rgba(15,38,64,0.18)] p-8 border-2 border-[#C9A84C] bg-[#0F2640] text-white flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <span className="rounded-full bg-[#C9A84C] px-3 py-1 text-xs font-bold text-[#0F2640]">
                {isAr ? "حزمة المذاكرة الكاملة" : "Complete Study Pack"}
              </span>
              <div>
                <p className="text-3xl font-extrabold text-white font-latin">
                  EGP {settings.defaultPriceEgp}{" "}
                  <span className="text-sm font-normal text-[#B8C6D4]">
                    {isAr ? "/ لكل موضوع" : "/ topic"}
                  </span>
                </p>
                <p className="text-xs text-[#C9A84C] mt-1">
                  {isAr ? "دفعة واحدة عند التفعيل — بدون اشتراك شهري" : "One-time purchase per pack — no recurring subscription"}
                </p>
              </div>
              <ul className="space-y-2.5 text-sm text-[#B8C6D4]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#C9A84C] shrink-0" />
                  <span>
                    {isAr ? "ملخص PDF مختوم باسمك وبريدك على كل صفحة" : "Watermarked PDF summary stamped with your name & email"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#C9A84C] shrink-0" />
                  <span>
                    {isAr ? "جميع الأسئلة التفاعلية مع الشرح الكامل" : "All interactive exam-style MCQs with explanations"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#C9A84C] shrink-0" />
                  <span>
                    {isAr ? "جميع البطاقات الذكية (Flashcards) والنص الكامل" : "Full interactive flashcard deck & transcript"}
                  </span>
                </li>
              </ul>
            </div>

            <Link
              href={`${prefix}/waitlist`}
              className="lb-btn-gold h-11 w-full inline-flex items-center justify-center text-sm"
            >
              {settings.paymentsEnabled
                ? isAr
                  ? "اشترِ حزمة الآن"
                  : "Get study pack"
                : isAr
                ? "انضم لقائمة الانتظار"
                : "Join launch waitlist"}
            </Link>
          </div>
        </div>

        {discountedCourses.length > 0 && (
          <div className="lb-card p-6 space-y-2">
            <h2 className="text-base font-bold text-[#0F2640]">
              {isAr ? "عروض وخصومات حالية" : "Active topic offers"}
            </h2>
            <div className="flex flex-wrap gap-3 text-xs">
              {discountedCourses.map((c) => (
                <Link
                  key={c.id}
                  href={`${prefix}/courses/${c.slug}`}
                  className="rounded-full bg-[#F5F0E8] px-3.5 py-1.5 font-semibold text-[#0F2640] hover:border hover:border-[#C9A84C]"
                >
                  {isAr && c.title_ar ? c.title_ar : c.title_en} — EGP {c.price_egp}{" "}
                  <span className="line-through text-[#5A6B7C]">EGP {c.old_price_egp}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
