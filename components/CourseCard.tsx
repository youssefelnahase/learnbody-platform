"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Heart, Play, Star } from "lucide-react";
import { EcgLine } from "@/components/EcgLine";
import { useI18n } from "@/components/I18nProvider";
import { formatDuration, pickLocalized } from "@/lib/i18n";
import type { CourseCardData } from "@/lib/data/catalog";

/**
 * v3 module card. A `courses` table row is a MODULE (a body system such as
 * CNS); its subjects are the `modules`-table rows inside it. Unreleased
 * modules (coming_soon, or published with no price set yet) show NO price:
 * the thumbnail is darkened with "قيد التجهيز" / "Coming soon" on it and
 * the visitor gets waitlist + wishlist actions instead of a buy button.
 */
export function CourseCard({
  course,
  paymentsEnabled = false,
  isLoggedIn = false,
  isWishlisted = false,
}: {
  course: CourseCardData;
  paymentsEnabled?: boolean;
  isLoggedIn?: boolean;
  isWishlisted?: boolean;
}) {
  const { locale, t, localizeHref } = useI18n();
  const title = pickLocalized(locale, course.title_en, course.title_ar);
  const [wishlisted, setWishlisted] = useState(isWishlisted);
  const [wishlistBusy, setWishlistBusy] = useState(false);

  const isComingSoon = course.status === "coming_soon";
  const isInReview = course.status === "in_review";
  const isDraft = course.status === "draft";
  // A published module with no price set yet (price 0) is not buyable —
  // the price is set per module in admin at publish time.
  const priceNotSet = course.status === "published" && !(course.price_egp > 0);
  const isUnreleased = isComingSoon || isDraft || isInReview || priceNotSet;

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

  const moduleHref = localizeHref(`/modules/${course.slug}`);
  const buyHref = localizeHref(
    paymentsEnabled
      ? `/checkout?module=${encodeURIComponent(course.slug)}`
      : `/waitlist?module=${encodeURIComponent(course.slug)}`
  );
  const waitlistHref = localizeHref(`/waitlist?module=${encodeURIComponent(course.slug)}`);

  const handleToggleWishlist = async () => {
    if (!isLoggedIn) {
      window.location.href = localizeHref(`/login?next=/modules/${course.slug}`);
      return;
    }
    setWishlistBusy(true);
    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: course.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as { saved?: boolean };
        setWishlisted(Boolean(data.saved));
      }
    } finally {
      setWishlistBusy(false);
    }
  };

  return (
    <article className="lb-card overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1 border border-slate-100">
      {/* Top 16:9 Thumbnail — darkened with "قيد التجهيز" for unreleased modules */}
      <div>
        <Link href={moduleHref} className="block relative aspect-video bg-[#0F2640] overflow-hidden">
          <div className={isUnreleased ? "absolute inset-0 brightness-[0.45]" : "absolute inset-0"}>
            <EcgLine className="absolute bottom-2 inset-x-0 w-full h-12" opacity={0.45} />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="h-12 w-12 rounded-full bg-[#C9A84C] text-[#0F2640] flex items-center justify-center shadow-lg transition-transform hover:scale-105">
                <Play className="h-5 w-5 fill-current ml-0.5" />
              </span>
            </div>
          </div>

          {isUnreleased && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="rounded-full bg-black/55 border border-white/25 px-4 py-1.5 text-sm font-extrabold text-white backdrop-blur-sm">
                {t.module.underPreparation}
              </span>
            </span>
          )}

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
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[#0F2640]/10 text-[#0F2640]">
              {t.module.title}
            </span>
            {title.isFallbackEnglish && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#5A6B7C]">
                {t.course.englishOnlyBadge}
              </span>
            )}
          </div>

          <Link href={moduleHref}>
            <h3 className="text-[17px] font-bold text-[#0F2640] leading-snug line-clamp-2 hover:text-[#1B3A5C] transition">
              {title.text}
            </h3>
          </Link>

          <p className="text-xs text-[#5A6B7C] font-latin">
            {course.subjectCount}{" "}
            {course.subjectCount === 1 ? t.module.subject : t.module.subjects} •{" "}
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

      {/* Price & CTA — no price at all for unreleased modules */}
      <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3">
        {isUnreleased ? (
          <>
            <span className="text-xs font-bold text-[#5A6B7C]">
              {priceNotSet ? t.module.noPriceYet : t.module.underPreparation}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleWishlist}
                disabled={wishlistBusy}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-full border border-slate-200 px-3 text-xs font-bold text-[#1B3A5C] hover:border-[#C9A84C] transition cursor-pointer disabled:opacity-60"
                title={t.course.addToWishlist}
              >
                <Heart className={`h-3.5 w-3.5 ${wishlisted ? "fill-red-500 text-red-500" : ""}`} />
                <span>{wishlisted ? t.course.inWishlist : t.course.addToWishlist}</span>
              </button>
              <Link
                href={waitlistHref}
                className="inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-bold border border-slate-200 text-[#5A6B7C] hover:border-[#1B3A5C] hover:text-[#1B3A5C] transition"
              >
                {t.course.joinWaitlistCta}
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="font-latin">
              <span className="text-lg font-extrabold text-[#0F2640]">
                EGP {course.price_egp}
              </span>
            </div>

            <Link href={buyHref} className="lb-btn-gold inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-bold transition">
              {t.module.buyModule}
            </Link>
          </>
        )}
      </div>
    </article>
  );
}
