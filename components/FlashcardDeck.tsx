"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Lock, RotateCw, X } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { pickLocalized } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import type { Flashcard } from "@/lib/types";

export function FlashcardDeck({
  courseId,
  courseSlug,
  lessonId,
  flashcards,
  hasAccess,
  isLoggedIn,
}: {
  courseId: string;
  courseSlug: string;
  lessonId: string;
  flashcards: Flashcard[];
  hasAccess: boolean;
  isLoggedIn: boolean;
}) {
  const { locale, t, localizeHref } = useI18n();
  const [queue, setQueue] = useState<Flashcard[]>(() =>
    hasAccess ? flashcards : flashcards.filter((f) => f.is_free_preview).slice(0, 1)
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [statusById, setStatusById] = useState<Record<string, "known" | "learning">>({});

  if (queue.length === 0) {
    return (
      <div className="lb-card p-6 text-sm text-[#5A6B7C]">
        {locale === "ar" ? "لا توجد فلاش كاردز لهذا الدرس بعد." : "No flashcards added for this lesson yet."}
      </div>
    );
  }

  const card = queue[index] ?? queue[0];
  const front = pickLocalized(locale, card.front_en, card.front_ar);
  const back = pickLocalized(locale, card.back_en, card.back_ar);

  const handleRate = (status: "known" | "learning") => {
    setStatusById((prev) => ({ ...prev, [card.id]: status }));
    trackEvent("flashcard_review", { lesson_id: lessonId, flashcard_id: card.id, status });

    if (isLoggedIn) {
      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "flashcard",
          courseId,
          lessonId,
          flashcardId: card.id,
          status,
        }),
      }).catch(() => {});
    }

    setFlipped(false);

    if (hasAccess && queue.length > 1) {
      if (status === "learning") {
        // Spaced repetition: re-insert "still learning" card a bit later in the deck
        const updated = [...queue];
        const [removed] = updated.splice(index, 1);
        const targetPos = Math.min(updated.length, index + 2);
        updated.splice(targetPos, 0, removed);
        setQueue(updated);
        setIndex((i) => (i >= updated.length ? 0 : i));
      } else {
        setIndex((i) => (i + 1) % queue.length);
      }
    }
  };

  return (
    <div className="space-y-5">
      {!hasAccess && (
        <p className="text-sm font-semibold text-[#A8892E]">{t.course.flashcardPreviewNote}</p>
      )}

      {hasAccess && (
        <div className="flex items-center justify-between text-xs font-semibold text-[#5A6B7C] font-latin">
          <span>
            Card {index + 1} / {queue.length}
          </span>
          <span>
            {Object.values(statusById).filter((s) => s === "known").length} / {queue.length}{" "}
            {t.course.knewIt}
          </span>
        </div>
      )}

      {/* 3D Flip Card (3:2 aspect) */}
      <div className="lb-perspective max-w-xl mx-auto">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="relative w-full aspect-[3/2] cursor-pointer text-start focus:outline-none"
        >
          <div
            className={`lb-preserve-3d relative h-full w-full ${flipped ? "lb-rotate-y-180" : ""}`}
          >
            {/* Front */}
            <div className="lb-backface-hidden absolute inset-0 lb-card border border-slate-100 p-8 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#A8892E] mb-3">
                {t.course.termLabel}
              </span>
              <h4 className="text-2xl sm:text-3xl font-extrabold text-[#0F2640]">{front.text}</h4>
              <span className="mt-6 inline-flex items-center gap-1.5 text-xs text-[#5A6B7C]">
                <RotateCw className="h-3.5 w-3.5 text-[#38BDF8]" />
                {t.course.flipCard}
              </span>
            </div>

            {/* Back */}
            <div className="lb-backface-hidden lb-rotate-y-180 absolute inset-0 rounded-[18px] bg-[#0F2640] text-white shadow-[0_8px_24px_rgba(15,38,64,0.18)] p-8 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C9A84C] mb-3">
                {t.course.definitionLabel}
              </span>
              <p className="text-lg sm:text-xl leading-relaxed font-medium text-white">
                {back.text}
              </p>
            </div>
          </div>
        </button>
      </div>

      {/* Action Buttons */}
      <div className="max-w-xl mx-auto flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => handleRate("known")}
          className="flex-1 h-12 rounded-full bg-[#10B981] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:brightness-95 transition cursor-pointer"
        >
          <Check className="h-4 w-4" />
          <span>{t.course.knewIt}</span>
        </button>
        <button
          type="button"
          onClick={() => handleRate("learning")}
          className="flex-1 h-12 rounded-full border-2 border-slate-300 bg-white text-[#5A6B7C] font-bold text-sm inline-flex items-center justify-center gap-2 hover:border-[#1B3A5C] hover:text-[#1B3A5C] transition cursor-pointer"
        >
          <X className="h-4 w-4" />
          <span>{t.course.stillLearning}</span>
        </button>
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
