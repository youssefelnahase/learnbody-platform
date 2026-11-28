"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Heart,
  Lock,
  Play,
  Star,
} from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { formatDuration, pickLocalized } from "@/lib/i18n";
import { VideoPlayer } from "@/components/VideoPlayer";
import { FlashcardDeck } from "@/components/FlashcardDeck";
import { trackEvent } from "@/lib/analytics";
import type { CourseDetailData } from "@/lib/data/catalog";
import type { AuthSessionUser } from "@/lib/auth-guards";

type TabKey = "overview" | "notes" | "flashcards" | "transcript";

export function CourseWorkspace({
  detail,
  user,
  paymentsEnabled = false,
}: {
  detail: CourseDetailData;
  user: AuthSessionUser | null;
  paymentsEnabled?: boolean;
}) {
  const { locale, t, localizeHref } = useI18n();
  const { course, modules, activeLesson, lessonAsset, questions, flashcards, hasAccess, reviews } =
    detail;

  // v3 §12 — the ACTIVE lesson's paid assets are open when the lesson
  // is fully free (itself / subject / module) OR the module is owned.
  // `hasAccess` stays module-level (purchase/admin) for the price card
  // and the review form; lesson assets use lessonHasAccess instead.
  const activeAccess = detail.activeLessonAccess;
  const lessonHasAccess = activeAccess?.paidAssetsFree ?? hasAccess;
  const lessonAccessById = detail.lessonAccessById ?? {};

  // v3: the buy button buys the whole MODULE. Manual (local) payments:
  // when the module is published, has a price set, and payments are
  // enabled, "Buy module" goes to the checkout page; coming_soon modules,
  // modules with no price yet, and disabled payments keep going to the
  // waitlist.
  const priceIsSet = course.price_egp > 0;
  const buyHref =
    course.status === "published" && priceIsSet && paymentsEnabled
      ? `/checkout?module=${encodeURIComponent(course.slug)}`
      : `/waitlist?module=${encodeURIComponent(course.slug)}`;

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [wishlisted, setWishlisted] = useState(detail.isWishlisted);
  const [openModuleId, setOpenModuleId] = useState<string | null>(modules[0]?.id ?? null);
  const [pdfMessage, setPdfMessage] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewSent, setReviewSent] = useState(false);

  const courseTitle = pickLocalized(locale, course.title_en, course.title_ar);
  const courseDesc = pickLocalized(locale, course.description_en, course.description_ar);
  const instructorTitle = pickLocalized(
    locale,
    course.instructor_title_en,
    course.instructor_title_ar
  );
  const outcomes =
    locale === "ar" && course.learning_outcomes_ar.length > 0
      ? course.learning_outcomes_ar
      : course.learning_outcomes_en;

  const totalLessons = modules.reduce((acc, m) => acc + m.lessons.length, 0) || 1;
  const totalDurationSec =
    modules.reduce(
      (acc, m) => acc + m.lessons.reduce((sum, l) => sum + (l.video_duration_sec || 60), 0),
      0
    ) || 60;

  // NOTE: no old-price / discount display — the "was EGP 100" price was
  // never real, so no saving may be advertised until the owner sets a real
  // previous price (see /pricing).
  const activeTitle = activeLesson
    ? pickLocalized(locale, activeLesson.title_en, activeLesson.title_ar).text
    : courseTitle.text;

  const transcript = activeLesson
    ? pickLocalized(locale, activeLesson.transcript_en, activeLesson.transcript_ar)
    : { text: "", isFallbackEnglish: false };

  const activeProgress = activeLesson ? detail.progressByLesson[activeLesson.id] : undefined;

  const handleToggleWishlist = async () => {
    if (!user) {
      window.location.href = localizeHref(`/login?next=/modules/${course.slug}`);
      return;
    }
    const res = await fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId: course.id }),
    });
    if (res.ok) {
      const data = (await res.json()) as { saved?: boolean };
      setWishlisted(Boolean(data.saved));
    }
  };

  const handleDownloadPdf = async () => {
    setPdfMessage(null);
    setDownloadingPdf(true);
    try {
      const lessonQuery = activeLesson ? `&lessonId=${activeLesson.id}` : "";
      const res = await fetch(`/api/courses/${course.slug}/pdf?locale=${locale}${lessonQuery}`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setPdfMessage(err.error || t.course.pdfNotUploaded);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `learnbody-${course.slug}-summary-${locale}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewText.trim()) return;
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId: course.id,
        rating: reviewRating,
        reviewText: reviewText.trim(),
      }),
    });
    if (res.ok) {
      setReviewSent(true);
      setReviewText("");
    }
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "overview", label: t.course.tabs.overview },
    { key: "notes", label: t.course.tabs.notes },
    { key: "flashcards", label: t.course.tabs.flashcards },
    { key: "transcript", label: t.course.tabs.transcript },
  ];

  const summaryPoints =
    lessonAsset &&
    (locale === "ar" && lessonAsset.summary_points_ar.length > 0
      ? lessonAsset.summary_points_ar
      : lessonAsset.summary_points_en);

  return (
    <div className="bg-[#FFFFFF] min-h-screen pb-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 space-y-6">
        {/* Admin In-Review / Draft Banner */}
        {course.status !== "published" && course.status !== "coming_soon" && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-amber-900">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                {course.status === "in_review" ? t.course.inReviewBanner : t.course.draftBanner}
              </span>
            </div>
            {user?.role && (
              <Link href="/admin/lessons" className="text-xs font-bold underline shrink-0">
                /admin/lessons
              </Link>
            )}
          </div>
        )}

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#5A6B7C]">
          <Link href={localizeHref("/")} className="hover:text-[#0F2640]">
            {t.nav.home}
          </Link>
          <span>/</span>
          <Link href={localizeHref("/modules")} className="hover:text-[#0F2640]">
            {t.nav.courses}
          </Link>
          <span>/</span>
          <span className="text-[#0F2640] font-semibold truncate">{courseTitle.text}</span>
        </nav>

        {/* Course Title & Meta */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640] tracking-tight">
              {courseTitle.text}
            </h1>
            {courseTitle.isFallbackEnglish && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-[#5A6B7C]">
                {t.course.englishOnlyBadge}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#5A6B7C] font-latin">
            {course.rating_count > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#0F2640]">
                <Star className="h-4 w-4 fill-[#C9A84C] text-[#C9A84C]" />
                {Number(course.rating_avg).toFixed(1)} ({course.rating_count})
              </span>
            )}
            <span>
              {totalLessons}{" "}
              {totalLessons === 1
                ? locale === "ar"
                  ? "درس"
                  : "lesson"
                : t.course.lessonsCount}
            </span>
            <span>•</span>
            <span>{formatDuration(totalDurationSec, locale)}</span>
            <span>•</span>
            <span>{t.levels[course.level]}</span>
          </div>
        </div>

        {/* v3 §12 — free-access badge for the active lesson. A fully-free
            lesson shows "Free" (video + summary + MCQs + flashcards all
            open); a video-only-free lesson shows "Video free" and its
            paid assets stay locked with the module buy button below. */}
        {activeLesson && activeAccess && activeAccess.level !== "paid" && (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                activeAccess.isFullyFree
                  ? "bg-[#10B981]/15 text-[#047857]"
                  : "bg-[#38BDF8]/15 text-[#0369A1]"
              }`}
            >
              {activeAccess.isFullyFree ? t.access.freeBadge : t.access.videoOnlyBadge}
            </span>
            <span className="text-xs font-semibold text-[#5A6B7C]">
              {activeLesson
                ? pickLocalized(locale, activeLesson.title_en, activeLesson.title_ar).text
                : ""}
              {activeAccess.isFullyFree ? ` — ${t.access.freeLessonNote}` : ""}
            </span>
          </div>
        )}

        {/* Main 2-column layout (mockup 07) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (8 cols): Video + Tabs */}
          <div className="lg:col-span-8 space-y-6">
            {course.status === "coming_soon" ? (
              <div className="rounded-[18px] bg-[#0F2640] p-10 text-center text-white space-y-4">
                <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-[#C9A84C]">
                  {t.course.comingSoon}
                </span>
                <h2 className="text-2xl font-bold">{courseTitle.text}</h2>
                <p className="text-sm text-[#B8C6D4] max-w-lg mx-auto">{t.course.comingSoonDesc}</p>
                <Link
                  href={localizeHref(`/waitlist?module=${encodeURIComponent(course.slug)}`)}
                  className="lb-btn-gold inline-flex h-11 items-center px-6 text-sm"
                >
                  {t.course.notifyMe}
                </Link>
              </div>
            ) : (
              <VideoPlayer
                courseId={course.id}
                lessonId={activeLesson?.id ?? course.id}
                lessonTitle={activeTitle}
                hasVideo={Boolean(activeLesson?.r2_video_key)}
                hasAudioDubAr={Boolean(activeLesson?.r2_audio_dub_ar_key)}
                hasSubtitlesEn={Boolean(activeLesson?.r2_subtitles_en_key)}
                hasSubtitlesAr={Boolean(activeLesson?.r2_subtitles_ar_key)}
                durationSec={activeLesson?.video_duration_sec ?? 60}
                buyerEmail={user?.email}
                isLoggedIn={Boolean(user)}
              />
            )}

            {/* Tabs Navigation */}
            <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto no-scrollbar">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`py-3 text-sm font-bold whitespace-nowrap border-b-2 transition cursor-pointer ${
                    activeTab === tab.key
                      ? "border-[#C9A84C] text-[#0F2640]"
                      : "border-transparent text-[#5A6B7C] hover:text-[#0F2640]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            {activeTab === "overview" && (
              <div className="space-y-8">
                {/* What you'll learn */}
                {outcomes.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="text-xl font-bold text-[#0F2640]">
                      {t.course.whatYouWillLearn}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {outcomes.map((item, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-sm text-[#1E293B]">
                          <span className="h-5 w-5 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* About this course */}
                <section className="space-y-2.5">
                  <h2 className="text-xl font-bold text-[#0F2640]">{t.course.aboutCourse}</h2>
                  <p className="text-sm sm:text-base leading-relaxed text-[#5A6B7C]">
                    {courseDesc.text}
                  </p>
                </section>

                {/* Instructor Card (matching mockup 07) */}
                <section className="lb-card border border-slate-100 p-5 flex items-center gap-4">
                  <div className="h-14 w-14 rounded-full bg-[#1B3A5C] text-[#C9A84C] font-bold text-lg flex items-center justify-center shrink-0 font-latin">
                    YE
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#0F2640]">{course.instructor_name}</h3>
                    <p className="text-xs sm:text-sm text-[#5A6B7C]">{instructorTitle.text}</p>
                  </div>
                </section>

                {/* Conditional Reviews */}
                {(reviews.length > 0 || (user && hasAccess)) && (
                  <section className="space-y-4">
                    {reviews.length > 0 && (
                      <div className="space-y-3">
                        <h2 className="text-xl font-bold text-[#0F2640]">
                          {t.course.reviewsTitle}
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {reviews.map((rev) => (
                            <div key={rev.id} className="lb-card border border-slate-100 p-4 space-y-2">
                              <div className="flex items-center gap-1">
                                {Array.from({ length: rev.rating }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className="h-3.5 w-3.5 fill-[#C9A84C] text-[#C9A84C]"
                                  />
                                ))}
                              </div>
                              <p className="text-sm text-[#1E293B]">{rev.review_text}</p>
                              <p className="text-xs font-bold text-[#0F2640]">
                                {rev.reviewer_name}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {user && hasAccess && (
                      <form
                        onSubmit={handleReviewSubmit}
                        className="lb-card border border-slate-100 p-5 space-y-3"
                      >
                        <h3 className="text-sm font-bold text-[#0F2640]">{t.course.leaveReview}</h3>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRating(star)}
                              className="cursor-pointer"
                            >
                              <Star
                                className={`h-5 w-5 ${
                                  star <= reviewRating
                                    ? "fill-[#C9A84C] text-[#C9A84C]"
                                    : "text-slate-300"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={reviewText}
                          onChange={(e) => setReviewText(e.target.value)}
                          placeholder={t.course.leaveReview}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#38BDF8] focus:outline-none"
                        />
                        <button type="submit" className="lb-btn-gold h-9 px-4 text-xs cursor-pointer">
                          {t.course.submitReview}
                        </button>
                        {reviewSent && (
                          <p className="text-xs font-medium text-[#10B981]">
                            {t.course.reviewPending}
                          </p>
                        )}
                      </form>
                    )}
                  </section>
                )}
              </div>
            )}

            {activeTab === "notes" && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <h2 className="text-xl font-bold text-[#0F2640]">{t.course.summaryTitle}</h2>
                  {lessonHasAccess && (
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={handleDownloadPdf}
                      className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {downloadingPdf ? t.course.downloadingPdf : t.course.downloadPdf}
                      </span>
                    </button>
                  )}
                </div>

                {pdfMessage && (
                  <p className="rounded-xl bg-[#F5F0E8] px-4 py-2.5 text-xs font-medium text-[#A8892E]">
                    {pdfMessage}
                  </p>
                )}

                {lessonHasAccess && summaryPoints && summaryPoints.length > 0 ? (
                  <div className="lb-card border border-slate-100 p-6 space-y-3">
                    {summaryPoints.map((pt, idx) => (
                      <div key={idx} className="flex items-start gap-3 text-sm sm:text-base text-[#1E293B]">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8] shrink-0 mt-2" />
                        <span>{pt}</span>
                      </div>
                    ))}
                    {lessonAsset?.summary_en && (
                      <p className="mt-4 pt-4 border-t border-slate-100 text-sm font-semibold text-[#1B3A5C]">
                        {pickLocalized(locale, lessonAsset.summary_en, lessonAsset.summary_ar).text}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-[18px] border border-[#E8D5B7] bg-[#F5F0E8] p-6 space-y-4">
                    <div className="flex items-start gap-3">
                      <Lock className="h-5 w-5 text-[#A8892E] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-[#0F2640]">
                          {activeLesson
                            ? pickLocalized(
                                locale,
                                activeLesson.summary_preview_en,
                                activeLesson.summary_preview_ar
                              ).text
                            : t.course.summaryTitle}
                        </p>
                        <p className="text-sm text-[#5A6B7C]">{t.course.summaryLockedNote}</p>
                      </div>
                    </div>
                    <Link
                      href={localizeHref(buyHref)}
                      className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center"
                    >
                      {t.course.enrollNow}
                    </Link>
                  </div>
                )}
              </div>
            )}

            {activeTab === "flashcards" &&
              (activeLesson ? (
                <FlashcardDeck
                  courseId={course.id}
                  courseSlug={course.slug}
                  lessonId={activeLesson.id}
                  flashcards={flashcards}
                  hasAccess={lessonHasAccess}
                  isLoggedIn={Boolean(user)}
                />
              ) : (
                <div className="lb-card p-6 text-sm text-[#5A6B7C]">
                  {t.course.includesComingSoon}
                </div>
              ))}

            {activeTab === "transcript" && (
              <div className="lb-card border border-slate-100 p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#0F2640] flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#38BDF8]" />
                    <span>{t.course.tabs.transcript}</span>
                  </h2>
                  {transcript.isFallbackEnglish && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-[#5A6B7C]">
                      {t.course.englishOnlyBadge}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-[#5A6B7C]">
                  {transcript.text ||
                    (locale === "ar"
                      ? "النص الكامل غير متاح لهذا الدرس بعد."
                      : "Transcript is not available for this lesson yet.")}
                </p>
              </div>
            )}

            {/* v3 Phase 2 — Questions live on their own page now, not inline
                here. The button takes the student to the lesson's question
                bank (reveal / exam / study modes). */}
            {activeLesson && (
              <section className="rounded-[18px] border border-[#E8D5B7] bg-[#F5F0E8] p-6 space-y-3">
                <h2 className="text-lg font-bold text-[#0F2640]">{t.questions.sectionTitle}</h2>
                <p className="text-sm text-[#5A6B7C] leading-relaxed">
                  {t.questions.sectionDesc}
                </p>
                {detail.questionCount > 0 ? (
                  <Link
                    href={localizeHref(
                      `/modules/${course.slug}/questions/${encodeURIComponent(activeLesson.slug)}`
                    )}
                    className="lb-btn-gold h-11 px-6 text-sm inline-flex items-center"
                  >
                    {detail.questionCount === 1
                      ? t.questions.practiceButtonOne
                      : t.questions.practiceButton.replace("{n}", String(detail.questionCount))}
                  </Link>
                ) : (
                  <p className="text-sm text-[#5A6B7C]">{t.questions.noQuestions}</p>
                )}
                {!lessonHasAccess && detail.questionCount > 0 && (
                  <p className="text-xs font-medium text-[#A8892E]">
                    {t.questions.freePreviewNote}
                  </p>
                )}
              </section>
            )}
          </div>

          {/* Right Column (4 cols): Price Card + Course Content Curriculum */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Price / Access Card */}
            <div className="lb-card border border-slate-100 p-6 space-y-4">
              {hasAccess ? (
                <>
                  <div className="rounded-xl bg-[#10B981]/12 px-4 py-3 text-sm font-bold text-[#047857] flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>{t.course.fullAccessBadge}</span>
                  </div>

                  {activeProgress && (
                    <div className="space-y-1.5 text-xs text-[#5A6B7C]">
                      <div className="flex justify-between">
                        <span>{t.course.progressLabel}</span>
                        <span className="font-bold text-[#0F2640] font-latin">
                          {activeProgress.questions_correct}/{detail.questionCount} MCQ •{" "}
                          {activeProgress.flashcards_known}/{flashcards.length} Cards
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-[#10B981]"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((activeProgress.questions_answered + activeProgress.flashcards_reviewed) /
                                  Math.max(1, detail.questionCount + flashcards.length)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={handleDownloadPdf}
                    className="lb-btn-gold w-full h-12 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>{downloadingPdf ? t.course.downloadingPdf : t.course.downloadPdf}</span>
                  </button>
                  {pdfMessage && (
                    <p className="text-xs text-[#A8892E] text-center">{pdfMessage}</p>
                  )}
                </>
              ) : (
                <>
                  {/* v3 §12 — this lesson is fully free: the visitor
                      already has its summary / questions / flashcards,
                      so say so (and offer the PDF) instead of only
                      showing the module buy button. */}
                  {lessonHasAccess && activeAccess?.isFullyFree && (
                    <>
                      <div className="rounded-xl bg-[#10B981]/12 px-4 py-3 text-sm font-bold text-[#047857] flex items-center gap-2">
                        <Check className="h-4 w-4 shrink-0" />
                        <span>{t.access.freeLessonNote}</span>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingPdf}
                        onClick={handleDownloadPdf}
                        className="lb-btn-gold w-full h-12 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                        <span>
                          {downloadingPdf ? t.course.downloadingPdf : t.course.downloadPdf}
                        </span>
                      </button>
                      {pdfMessage && (
                        <p className="text-xs text-[#A8892E] text-center">{pdfMessage}</p>
                      )}
                    </>
                  )}
                  {priceIsSet ? (
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-2.5 font-latin">
                        <span className="text-3xl font-extrabold text-[#0F2640]">
                          EGP {course.price_egp}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#10B981]">
                        {t.course.oneTimePayment}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm font-bold text-[#5A6B7C]">{t.module.noPriceYet}</p>
                  )}

                  <Link
                    href={localizeHref(buyHref)}
                    onClick={() =>
                      trackEvent("begin_checkout", { course_id: course.id, price: course.price_egp })
                    }
                    className="lb-btn-gold w-full h-12 inline-flex items-center justify-center text-sm"
                  >
                    {course.status === "coming_soon" || !priceIsSet
                      ? t.course.notifyMe
                      : paymentsEnabled
                      ? t.module.buyModule
                      : t.course.joinWaitlistCta}
                  </Link>

                  {Boolean(activeLesson?.r2_video_key) && (
                    <a
                      href="#course-video-player"
                      className="lb-btn-outline-navy w-full h-11 inline-flex items-center justify-center text-sm"
                    >
                      {t.course.watchFree}
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleWishlist}
                    className="w-full h-10 rounded-full border border-slate-200 text-xs font-semibold text-[#1B3A5C] hover:border-[#C9A84C] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${wishlisted ? "fill-red-500 text-red-500" : ""}`}
                    />
                    <span>{wishlisted ? t.course.inWishlist : t.course.addToWishlist}</span>
                  </button>
                </>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs text-[#1E293B]">
                <p className="font-bold text-[#0F2640]">{t.course.includesTitle}</p>
                {course.status === "coming_soon" || !activeLesson ? (
                  <p className="text-xs text-[#5A6B7C] leading-relaxed">
                    {t.course.includesComingSoon}
                  </p>
                ) : (
                  <>
                    {Boolean(activeLesson.r2_video_key) && (
                      <div className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                        <span>
                          {totalLessons}{" "}
                          {totalLessons === 1
                            ? t.course.includesLessonsOne
                            : t.course.includesLessonsOther}{" "}
                          ({formatDuration(totalDurationSec, locale)})
                        </span>
                      </div>
                    )}
                    {questions.length > 0 && (
                      <div className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                        <span>
                          {questions.length}{" "}
                          {questions.length === 1
                            ? t.course.includesQuizOne
                            : t.course.includesQuizOther}
                        </span>
                      </div>
                    )}
                    {flashcards.length > 0 && (
                      <div className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                        <span>
                          {flashcards.length}{" "}
                          {flashcards.length === 1
                            ? t.course.includesCardsOne
                            : t.course.includesCardsOther}
                        </span>
                      </div>
                    )}
                    {Boolean(
                      lessonAsset?.r2_pdf_en_key ||
                        lessonAsset?.r2_pdf_ar_key ||
                        lessonAsset?.summary_points_en.length
                    ) && (
                      <div className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#10B981] shrink-0" />
                        <span>{t.course.includesPdf}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Module Content Accordion — v3: each "module" row here is a SUBJECT inside this module (matching mockup 07) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F2640]">{t.course.courseContent}</h2>
                <span className="text-xs text-[#5A6B7C] font-latin">
                  {totalLessons}{" "}
                  {totalLessons === 1
                    ? locale === "ar"
                      ? "درس"
                      : "lesson"
                    : t.course.lessonsCount}{" "}
                  • {formatDuration(totalDurationSec, locale)}
                </span>
              </div>

              <div className="space-y-2.5">
                {modules.map((mod) => {
                  const modTitle = pickLocalized(locale, mod.title_en, mod.title_ar);
                  const isOpen = openModuleId === mod.id;
                  return (
                    <div key={mod.id} className="lb-card border border-slate-100 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenModuleId(isOpen ? null : mod.id)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-start text-sm font-bold text-[#0F2640] hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 text-[#1B3A5C]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[#1B3A5C]" />
                          )}
                          <span>{modTitle.text}</span>
                        </span>
                      </button>

                      {isOpen && (
                        <div className="border-t border-slate-100 divide-y divide-slate-100">
                          {mod.lessons.map((lesson, idx) => {
                            const lTitle = pickLocalized(locale, lesson.title_en, lesson.title_ar);
                            const lp = detail.progressByLesson[lesson.id];
                            const isCurrent = activeLesson?.id === lesson.id;
                            // v3 §12 — "Free" badge on fully-free lessons
                            // in the module outline.
                            const lessonAccess = lessonAccessById[lesson.id];

                            return (
                              <Link
                                key={lesson.id}
                                href={localizeHref(
                                  `/modules/${course.slug}?lesson=${encodeURIComponent(lesson.slug)}`
                                )}
                                className={`flex items-center justify-between gap-3 px-4 py-3 text-xs transition ${
                                  isCurrent ? "bg-[#F5F0E8]/70 font-semibold" : "hover:bg-slate-50"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {lp?.completed ? (
                                    <span className="h-5 w-5 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0">
                                      <Check className="h-3 w-3" />
                                    </span>
                                  ) : (
                                    <span className="h-5 w-5 rounded-full border border-slate-300 text-[#1B3A5C] flex items-center justify-center shrink-0">
                                      <Play className="h-2.5 w-2.5 fill-current" />
                                    </span>
                                  )}
                                  <span className="truncate text-[#1E293B]">
                                    {idx + 1}. {lTitle.text}
                                  </span>
                                  {lessonAccess?.isFullyFree && (
                                    <span className="shrink-0 rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-bold text-[#047857]">
                                      {t.access.freeBadge}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[#5A6B7C] shrink-0 font-latin">
                                  {formatDuration(lesson.video_duration_sec || 60, locale)}
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
