"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Lock, X } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { pickLocalized } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import type { Question } from "@/lib/types";

export function McqWidget({
  courseId,
  courseSlug,
  lessonId,
  questions,
  hasAccess,
  isLoggedIn,
}: {
  courseId: string;
  courseSlug: string;
  lessonId: string;
  questions: Question[];
  hasAccess: boolean;
  isLoggedIn: boolean;
}) {
  const { locale, t, localizeHref } = useI18n();
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedByQ, setSelectedByQ] = useState<Record<string, number>>({});
  const [shuffledOrderByQ, setShuffledOrderByQ] = useState<Record<string, number[]>>({});

  React.useEffect(() => {
    const nextOrders: Record<string, number[]> = {};
    for (const q of questions) {
      const indices = [0, 1, 2, 3];
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      nextOrders[q.id] = indices;
    }
    setShuffledOrderByQ(nextOrders);
  }, [questions]);

  if (questions.length === 0) {
    return (
      <div className="lb-card p-6 text-sm text-[#5A6B7C]">
        {locale === "ar" ? "لا توجد أسئلة مضافة لهذا الدرس بعد." : "No MCQs added for this lesson yet."}
      </div>
    );
  }

  const visibleQuestions = hasAccess
    ? questions
    : questions.filter((q) => q.is_free_preview).slice(0, 1);

  const current = visibleQuestions[activeIndex] ?? visibleQuestions[0];
  const selected = selectedByQ[current.id];
  const isAnswered = typeof selected === "number";

  const qTitle = pickLocalized(locale, current.question_en, current.question_ar);
  const explanation = pickLocalized(locale, current.explanation_en, current.explanation_ar);
  const rawOptions =
    locale === "ar" && current.options_ar && current.options_ar.length === 4
      ? current.options_ar
      : current.options_en;
  const order = shuffledOrderByQ[current.id] ?? [0, 1, 2, 3];
  const options = order.map((origIdx) => ({ origIdx, text: rawOptions[origIdx] ?? "" }));

  const handleSelect = (origIdx: number) => {
    if (isAnswered) return;
    setSelectedByQ((prev) => ({ ...prev, [current.id]: origIdx }));
    const isCorrect = origIdx === current.correct_index;

    trackEvent("quiz_answer", {
      lesson_id: lessonId,
      question_id: current.id,
      is_correct: isCorrect,
    });

    if (isLoggedIn) {
      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "question",
          courseId,
          lessonId,
          questionId: current.id,
          selectedIndex: origIdx,
          isCorrect,
        }),
      }).catch(() => {});
    }
  };

  return (
    <div className="space-y-5">
      {!hasAccess && (
        <p className="text-sm font-semibold text-[#A8892E]">{t.course.quizPreviewNote}</p>
      )}

      {hasAccess && visibleQuestions.length > 1 && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {visibleQuestions.map((q, idx) => {
              const ans = selectedByQ[q.id];
              const done = typeof ans === "number";
              const ok = ans === q.correct_index;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`h-8 w-8 rounded-full text-xs font-bold font-latin transition cursor-pointer ${
                    idx === activeIndex
                      ? "bg-[#0F2640] text-white"
                      : done
                      ? ok
                        ? "bg-[#10B981]/20 text-[#047857]"
                        : "bg-red-100 text-red-700"
                      : "bg-[#F5F0E8] text-[#1B3A5C]"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-semibold text-[#5A6B7C] font-latin">
            {Object.keys(selectedByQ).length} / {visibleQuestions.length} {t.course.questionsCompleted}
          </span>
        </div>
      )}

      <div className="lb-card p-6 border border-slate-100 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-lg sm:text-xl font-bold text-[#0F2640]">{qTitle.text}</h4>
          {qTitle.isFallbackEnglish && (
            <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-[#5A6B7C]">
              {t.course.englishOnlyBadge}
            </span>
          )}
        </div>

        <div className="space-y-2.5">
          {options.map(({ origIdx, text }) => {
            const isCorrectOpt = origIdx === current.correct_index;
            const isPicked = selected === origIdx;

            let optionClasses =
              "border-slate-200 bg-[#F5F0E8]/60 hover:border-[#1B3A5C] text-[#1E293B]";
            if (isAnswered) {
              if (isCorrectOpt) {
                optionClasses = "border-[#10B981] bg-[#10B981]/12 text-[#065F46] font-semibold";
              } else if (isPicked) {
                optionClasses = "border-red-400 bg-red-50 text-red-800";
              } else {
                optionClasses = "border-slate-200 bg-slate-50 text-[#5A6B7C] opacity-75";
              }
            }

            return (
              <button
                key={origIdx}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelect(origIdx)}
                className={`w-full rounded-[12px] border px-4 py-3 text-sm sm:text-base flex items-center justify-between gap-3 transition text-start cursor-pointer disabled:cursor-default ${optionClasses}`}
              >
                <span>{text}</span>
                {isAnswered && isCorrectOpt && (
                  <Check className="h-5 w-5 shrink-0 text-[#10B981]" />
                )}
                {isAnswered && isPicked && !isCorrectOpt && (
                  <X className="h-5 w-5 shrink-0 text-red-500" />
                )}
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p
              className={`text-sm font-medium ${
                selected === current.correct_index ? "text-[#10B981]" : "text-red-600"
              }`}
            >
              {explanation.text}
            </p>

            {hasAccess && activeIndex < visibleQuestions.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveIndex((i) => i + 1)}
                className="lb-btn-gold h-10 px-5 text-xs shrink-0 cursor-pointer"
              >
                {t.course.nextQuestion}
              </button>
            )}
          </div>
        )}
      </div>

      {!hasAccess && (
        <div className="rounded-[18px] border border-[#E8D5B7] bg-[#F5F0E8] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 text-[#A8892E] shrink-0 mt-0.5" />
            <p className="text-sm text-[#1E293B]">{t.course.summaryLockedNote}</p>
          </div>
          <Link
            href={localizeHref(`/waitlist?course=${encodeURIComponent(courseSlug)}`)}
            className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center shrink-0"
          >
            {t.course.enrollNow}
          </Link>
        </div>
      )}
    </div>
  );
}
