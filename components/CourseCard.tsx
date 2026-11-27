"use client";

import React from "react";
import Link from "next/link";
import { Play, Star } from "lucide-react";
import { EcgLine } from "@/components/EcgLine";
import { useI18n } from "@/components/I18nProvider";
import { formatDuration, pickLocalized } from "@/lib/i18n";
import type { CourseCardData } from "@/lib/data/catalog";

const CATEGORY_PILL: Record<string, { bg: string; text: string }> = {
  physiology: { bg: "bg-[#38BDF8]/15", text: "text-[#0284C7]" },
  anatomy: { bg: "bg-[#C9A84C]/20", text: "text-[#A8892E]" },
  internal: { bg: "bg-[#10B981]/15", text: "text-[#047857]" },
  cardiology: { bg: "bg-[#E07A6E]/15", text: "text-[#B91C1C]" },
  pharma: { bg: "bg-[#8B5CF6]/15", text: "text-[#6D28D9]" },
};

export function CourseCard({
  course,
  paymentsEnabled = false,
}: {
  course: CourseCardData;
  paymentsEnabled?: boolean;
}) {
  const { locale, t, localizeHref } = useI18n();
  const title = pickLocalized(locale, course.title_en, course.title_ar);
  const pill = CATEGORY_PILL[course.category] ?? CATEGORY_PILL.physiology;
  const isComingSoon = course.status === "coming_soon";
  const isInReview = course.status === "in_review";
  const isDraft = course.status === "draft";
  const hasDiscount =
    typeof course.old_price_egp === "number" && course.old_price_egp > course.price_egp;

  const badgeText =
    isInReview
      ? locale === "ar"
        ? "قيد المراجعة"
        : "In Review"
      : isDraft
      ? locale === "ar"
        ? "مسودة"
        : "Draft"
      : isComingSoon
      ? t.course.comingSoon
      : course.badge === "bestseller"
      ? locale === "ar"
        ? "الأكثر طلباً"
        : "Bestseller"
      : course.badge === "new"
      ? locale === "ar"
        ? "جديد"
        : "New"
      : null;

  return (
    <article className="lb-card overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1 border border-slate-100">
      {/* Top 16:9 Thumbnail */}
      <div>
        <Link href={localizeHref(`/courses/${course.slug}`)} className="block relative aspect-video bg-[#0F2640] overflow-hidden">
          <EcgLine className="absolute bottom-2 inset-x-0 w-full h-12" opacity={0.45} />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="h-12 w-12 rounded-full bg-[#C9A84C] text-[#0F2640] flex items-center justify-center shadow-lg transition-transform hover:scale-105">
              <Play className="h-5 w-5 fill-current ml-0.5" />
            </span>
          </div>

          {badgeText && (
            <span
              className={`absolute top-3 left-3 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isComingSoon || isDraft
                  ? "bg-white/15 text-[#B8C6D4] backdrop-blur-sm"
                  : isInReview
                  ? "bg-amber-400 text-[#0F2640]"
                  : "bg-[#C9A84C] text-[#0F2640]"
              }`}
            >
              {badgeText}
            </span>
          )}

          <span className="font-latin absolute top-3 right-3 rounded-full bg-[#0F2640]/80 border border-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            {formatDuration(course.totalDurationSec, locale)}
          </span>
        </Link>

        {/* Body */}
        <div className="p-5 pb-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.bg} ${pill.text}`}>
              {t.categories[course.category]}
            </span>
            {title.isFallbackEnglish && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#5A6B7C]">
                {t.course.englishOnlyBadge}
              </span>
            )}
          </div>

          <Link href={localizeHref(`/courses/${course.slug}`)}>
            <h3 className="text-[17px] font-bold text-[#0F2640] leading-snug line-clamp-2 hover:text-[#1B3A5C] transition">
              {title.text}
            </h3>
          </Link>

          <p className="text-xs text-[#5A6B7C] font-latin">
            {course.lessonCount}{" "}
            {course.lessonCount === 1
              ? locale === "ar"
                ? "درس"
                : "lesson"
              : t.course.lessonsCount}{" "}
            • {t.levels[course.level]}
          </p>

          {/* Ratings ONLY shown when real reviews exist */}
          {course.rating_count > 0 && (
            <div className="flex items-center gap-1 text-xs font-semibold text-[#0F2640] font-latin">
              <Star className="h-3.5 w-3.5 fill-[#C9A84C] text-[#C9A84C]" />
              <span>{Number(course.rating_avg).toFixed(1)}</span>
              <span className="text-[#5A6B7C] font-normal">({course.rating_count})</span>
            </div>
          )}
        </div>
      </div>

      {/* Price & CTA */}
      <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3">
        <div className="font-latin">
          <span className="text-lg font-extrabold text-[#0F2640]">
            EGP {course.price_egp}
          </span>
          {hasDiscount && (
            <span className="ml-2 text-xs text-[#5A6B7C] line-through">
              EGP {course.old_price_egp}
            </span>
          )}
        </div>

        <Link
          href={localizeHref(`/courses/${course.slug}`)}
          className={`inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-bold transition ${
            isComingSoon || isDraft || isInReview
              ? "border border-slate-200 text-[#5A6B7C] hover:border-[#1B3A5C] hover:text-[#1B3A5C]"
              : "lb-btn-gold"
          }`}
        >
          {isComingSoon
            ? t.course.comingSoon
            : isDraft || isInReview
            ? t.course.previewLabel
            : paymentsEnabled
            ? t.course.enrollNow
            : t.course.joinWaitlistCta}
        </Link>
      </div>
    </article>
  );
}
