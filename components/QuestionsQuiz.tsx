"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye, GraduationCap, BookOpen, RotateCcw, X } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { pickLocalized } from "@/lib/i18n";
import { shuffledOptionOrder, type QuizMode } from "@/lib/questions";
import type { Question } from "@/lib/types";

export interface QuestionsQuizProps {
  lessonTitle: string;
  courseId: string;
  lessonId: string;
  questions: Question[];
  totalCount: number;
  hasAccess: boolean;
  isLoggedIn: boolean;
  backHref: string;
}

type Phase = "picker" | "quiz" | "result";

function fill(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    template
  );
}

export function QuestionsQuiz({
  lessonTitle,
  courseId,
  lessonId,
  questions,
  totalCount,
  hasAccess,
  isLoggedIn,
  backHref,
}: QuestionsQuizProps) {
  const { locale, t, localizeHref } = useI18n();
  const [mode, setMode] = useState<QuizMode | null>(null);
  const [phase, setPhase] = useState<Phase>("picker");
  const [attemptKey, setAttemptKey] = useState(0);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  // Options are shuffled once per attempt (exam + study). Reveal mode
  // shows the original order with the answer marked.
  const shuffleByQ = useMemo(() => {
    if (!mode || mode === "reveal") return {};
    const map: Record<string, number[]> = {};
    for (const q of questions) {
      map[q.id] = shuffledOptionOrder(q.options_en.length);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, attemptKey, questions]);

  const startMode = (next: QuizMode) => {
    setMode(next);
    setPhase("quiz");
    setAttemptKey((k) => k + 1);
    setIndex(0);
    setAnswers({});
    setSaveState("idle");
  };

  const resetToPicker = () => {
    setMode(null);
    setPhase("picker");
    setAnswers({});
    setSaveState("idle");
  };

  const saveAttempt = async (finalAnswers: Record<string, number>, saveMode: QuizMode) => {
    if (!isLoggedIn) return;
    setSaveState("saving");
    try {
      const res = await fetch("/api/questions/attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          lessonId,
          mode: saveMode,
          answers: Object.entries(finalAnswers).map(([question_id, selected_index]) => ({
            question_id,
            selected_index,
          })),
        }),
      });
      setSaveState(res.ok ? "saved" : "failed");
    } catch {
      setSaveState("failed");
    }
  };

  const submitExam = () => {
    setPhase("result");
    void saveAttempt(answers, "exam");
  };

  const finishStudy = () => {
    setPhase("result");
    void saveAttempt(answers, "study");
  };

  if (questions.length === 0) {
    return (
      <div className="space-y-6">
        <Link
          href={localizeHref(backHref)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1B3A5C] hover:text-[#0F2640]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.questions.backToLesson}
        </Link>
        <div className="lb-card p-8 text-center text-sm text-[#5A6B7C]">{t.questions.noQuestions}</div>
      </div>
    );
  }

  const score = questions.reduce(
    (acc, q) => acc + (answers[q.id] === q.correct_index ? 1 : 0),
    0
  );
  const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
  const current = questions[index];
  const currentSelected = current ? answers[current.id] : undefined;
  const currentAnswered = typeof currentSelected === "number";

  const renderOptions = (q: Question, opts: { showFeedback: boolean; disabled: boolean }) => {
    const qTitle = pickLocalized(locale, q.question_en, q.question_ar);
    const explanation = pickLocalized(locale, q.explanation_en, q.explanation_ar);
    const rawOptions =
      locale === "ar" && q.options_ar && q.options_ar.length === q.options_en.length
        ? q.options_ar
        : q.options_en;
    const order = shuffleByQ[q.id] ?? q.options_en.map((_, i) => i);
    const displayed = order.map((origIdx) => ({ origIdx, text: rawOptions[origIdx] ?? "" }));
    const selected = answers[q.id];
    const answered = typeof selected === "number";

    return (
      <div className="space-y-4">
        <h3 className="text-lg sm:text-xl font-bold text-[#0F2640]">{qTitle.text}</h3>
        <div className="space-y-2.5">
          {displayed.map(({ origIdx, text }) => {
            const isCorrectOpt = origIdx === q.correct_index;
            const isPicked = selected === origIdx;
            let cls = "border-slate-200 bg-[#F5F0E8]/60 hover:border-[#1B3A5C] text-[#1E293B]";
            if (opts.showFeedback && answered) {
              if (isCorrectOpt) cls = "border-[#10B981] bg-[#10B981]/12 text-[#065F46] font-semibold";
              else if (isPicked) cls = "border-red-400 bg-red-50 text-red-800";
              else cls = "border-slate-200 bg-slate-50 text-[#5A6B7C] opacity-75";
            } else if (isPicked) {
              cls = "border-[#1B3A5C] bg-[#1B3A5C]/8 text-[#0F2640] font-semibold";
            }
            return (
              <button
                key={origIdx}
                type="button"
                disabled={opts.disabled}
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: origIdx }))}
                className={`w-full rounded-[12px] border px-4 py-3 text-sm sm:text-base flex items-center justify-between gap-3 transition text-start cursor-pointer disabled:cursor-default ${cls}`}
              >
                <span>{text}</span>
                {opts.showFeedback && answered && isCorrectOpt && (
                  <Check className="h-5 w-5 shrink-0 text-[#10B981]" />
                )}
                {opts.showFeedback && answered && isPicked && !isCorrectOpt && (
                  <X className="h-5 w-5 shrink-0 text-red-500" />
                )}
              </button>
            );
          })}
        </div>
        {opts.showFeedback && answered && (
          <div
            className={`rounded-xl px-4 py-3 text-sm font-medium ${
              selected === q.correct_index ? "bg-[#10B981]/12 text-[#065F46]" : "bg-red-50 text-red-800"
            }`}
          >
            <p className="font-bold">
              {selected === q.correct_index ? t.questions.correct : t.questions.incorrect}
            </p>
            {explanation.text && (
              <p className="mt-1">
                <span className="font-bold">{t.questions.explanation}: </span>
                {explanation.text}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderReviewList = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-[#0F2640]">{t.questions.reviewAnswers}</h3>
      {questions.map((q, qi) => {
        const qTitle = pickLocalized(locale, q.question_en, q.question_ar);
        const explanation = pickLocalized(locale, q.explanation_en, q.explanation_ar);
        const rawOptions =
          locale === "ar" && q.options_ar && q.options_ar.length === q.options_en.length
            ? q.options_ar
            : q.options_en;
        const selected = answers[q.id];
        const ok = selected === q.correct_index;
        return (
          <div key={q.id} className="lb-card border border-slate-100 p-5 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-bold text-[#0F2640]">
                {qi + 1}. {qTitle.text}
              </p>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  ok ? "bg-[#10B981]/15 text-[#047857]" : "bg-red-100 text-red-700"
                }`}
              >
                {typeof selected === "number"
                  ? ok
                    ? t.questions.correct
                    : t.questions.incorrect
                  : t.questions.notAnswered}
              </span>
            </div>
            <p className="text-xs text-[#5A6B7C]">
              {t.questions.yourAnswer}:{" "}
              {typeof selected === "number" ? rawOptions[selected] ?? "—" : t.questions.notAnswered}
              {" • "}
              {t.questions.correctAnswer}: {rawOptions[q.correct_index] ?? ""}
            </p>
            {explanation.text && (
              <p className="text-sm text-[#1E293B]">
                <span className="font-bold">{t.questions.explanation}: </span>
                {explanation.text}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={localizeHref(backHref)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1B3A5C] hover:text-[#0F2640]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.questions.backToLesson}
        </Link>
        {phase !== "picker" && (
          <button
            type="button"
            onClick={resetToPicker}
            className="text-xs font-bold text-[#5A6B7C] hover:text-[#0F2640] cursor-pointer"
          >
            {t.questions.changeMode}
          </button>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-wide text-[#C9A84C]">
          {lessonTitle}
        </p>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2640]">{t.questions.bankTitle}</h1>
        <p className="text-sm text-[#5A6B7C]">
          {questions.length === 1
            ? t.questions.questionsCountOne
            : fill(t.questions.questionsCount, { n: questions.length })}
          {!hasAccess && totalCount > questions.length && (
            <> — {fill(t.questions.unlockNote, { total: totalCount })}</>
          )}
        </p>
        {!hasAccess && questions.length > 0 && (
          <p className="text-sm font-semibold text-[#A8892E]">{t.questions.freePreviewNote}</p>
        )}
      </div>

      {/* Mode picker */}
      {phase === "picker" && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#0F2640]">{t.questions.chooseMode}</h2>
          <p className="text-sm text-[#5A6B7C]">{t.questions.chooseModeDesc}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                { key: "reveal", icon: Eye, title: t.questions.revealMode, desc: t.questions.revealModeDesc },
                { key: "exam", icon: GraduationCap, title: t.questions.examMode, desc: t.questions.examModeDesc },
                { key: "study", icon: BookOpen, title: t.questions.studyMode, desc: t.questions.studyModeDesc },
              ] as const
            ).map(({ key, icon: Icon, title, desc }) => (
              <button
                key={key}
                type="button"
                onClick={() => startMode(key)}
                className="lb-card border border-slate-100 p-6 text-start space-y-3 hover:border-[#C9A84C] transition cursor-pointer"
              >
                <span className="h-11 w-11 rounded-full bg-[#0F2640] text-[#C9A84C] flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="block text-base font-bold text-[#0F2640]">{title}</span>
                <span className="block text-sm leading-relaxed text-[#5A6B7C]">{desc}</span>
                <span className="lb-btn-gold h-9 px-4 text-xs inline-flex items-center">{t.questions.start}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Reveal mode: the whole bank as a list, answers visible upfront */}
      {phase === "quiz" && mode === "reveal" && (
        <div className="space-y-4">
          {questions.map((q, qi) => {
            const explanation = pickLocalized(locale, q.explanation_en, q.explanation_ar);
            const rawOptions =
              locale === "ar" && q.options_ar && q.options_ar.length === q.options_en.length
                ? q.options_ar
                : q.options_en;
            return (
              <div key={q.id} className="lb-card border border-slate-100 p-6 space-y-3">
                <p className="text-xs font-bold text-[#C9A84C] font-latin">
                  {fill(t.questions.questionOf, { x: qi + 1, y: questions.length })}
                </p>
                <h3 className="text-base sm:text-lg font-bold text-[#0F2640]">
                  {pickLocalized(locale, q.question_en, q.question_ar).text}
                </h3>
                <ul className="space-y-2">
                  {rawOptions.map((opt, oi) => (
                    <li
                      key={oi}
                      className={`rounded-[12px] border px-4 py-2.5 text-sm flex items-center justify-between gap-3 ${
                        oi === q.correct_index
                          ? "border-[#10B981] bg-[#10B981]/12 text-[#065F46] font-semibold"
                          : "border-slate-200 bg-slate-50 text-[#5A6B7C]"
                      }`}
                    >
                      <span>{opt}</span>
                      {oi === q.correct_index && <Check className="h-5 w-5 shrink-0 text-[#10B981]" />}
                    </li>
                  ))}
                </ul>
                {explanation.text && (
                  <p className="rounded-xl bg-[#F5F0E8] px-4 py-3 text-sm text-[#1E293B]">
                    <span className="font-bold">{t.questions.explanation}: </span>
                    {explanation.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Exam + study: one question at a time */}
      {phase === "quiz" && (mode === "exam" || mode === "study") && current && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 text-xs font-semibold text-[#5A6B7C]">
            <span className="font-latin">
              {fill(t.questions.questionOf, { x: index + 1, y: questions.length })}
            </span>
            <span className="font-latin">
              {Object.keys(answers).length} / {questions.length}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-[#C9A84C] transition-all"
              style={{ width: `${((index + (currentAnswered ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>

          {/* Numbered navigation (exam only — study moves forward one by one) */}
          {mode === "exam" && questions.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              {questions.map((q, qi) => {
                const done = typeof answers[q.id] === "number";
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setIndex(qi)}
                    className={`h-8 w-8 rounded-full text-xs font-bold font-latin transition cursor-pointer ${
                      qi === index
                        ? "bg-[#0F2640] text-white"
                        : done
                          ? "bg-[#10B981]/20 text-[#047857]"
                          : "bg-[#F5F0E8] text-[#1B3A5C]"
                    }`}
                  >
                    {qi + 1}
                  </button>
                );
              })}
            </div>
          )}

          <div className="lb-card p-6 border border-slate-100">
            {renderOptions(current, {
              // Exam: no feedback at all while answering.
              // Study: feedback appears the moment an answer is picked.
              showFeedback: mode === "study",
              disabled: mode === "study" && currentAnswered,
            })}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="lb-btn-outline-navy h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
            >
              {t.questions.previous}
            </button>
            {index < questions.length - 1 ? (
              <button
                type="button"
                disabled={!currentAnswered}
                onClick={() => setIndex((i) => i + 1)}
                className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
              >
                {mode === "study" ? t.questions.next : t.questions.next}
              </button>
            ) : mode === "exam" ? (
              <button
                type="button"
                disabled={!currentAnswered}
                onClick={submitExam}
                className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
              >
                {t.questions.submitExam}
              </button>
            ) : (
              <button
                type="button"
                disabled={!currentAnswered}
                onClick={finishStudy}
                className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
              >
                {t.questions.finishStudy}
              </button>
            )}
          </div>
          {!currentAnswered && (
            <p className="text-xs text-[#5A6B7C] text-center">{t.questions.selectAnswerFirst}</p>
          )}
        </div>
      )}

      {/* Result screen (exam + study) */}
      {phase === "result" && mode && mode !== "reveal" && (
        <div className="space-y-6">
          <div className="lb-card border border-slate-100 p-6 sm:p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#5A6B7C]">
              {mode === "exam" ? t.questions.yourScore : t.questions.studyComplete}
            </p>
            <p className="text-4xl font-extrabold text-[#0F2640] font-latin">
              {score} / {questions.length}
            </p>
            <p className="text-sm font-bold text-[#C9A84C] font-latin">
              {fill(t.questions.percentCorrect, { pct })}
            </p>
            <p className="text-sm text-[#5A6B7C]">
              {mode === "study"
                ? fill(t.questions.studyCompleteDesc, { total: questions.length, score })
                : fill(t.questions.youScored, { score, total: questions.length })}
            </p>
            {saveState === "saving" && (
              <p className="text-xs text-[#5A6B7C]">{t.questions.saving}</p>
            )}
            {saveState === "saved" && (
              <p className="text-xs font-bold text-[#047857]">{t.questions.attemptSaved}</p>
            )}
            {saveState === "failed" && (
              <p className="text-xs font-medium text-red-600">{t.questions.attemptSaveFailed}</p>
            )}
            {!isLoggedIn && (
              <p className="text-xs text-[#5A6B7C]">{t.questions.loginToSave}</p>
            )}
            <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
              <button
                type="button"
                onClick={() => startMode(mode)}
                className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                {t.questions.retake}
              </button>
              <button
                type="button"
                onClick={resetToPicker}
                className="lb-btn-outline-navy h-10 px-5 text-xs cursor-pointer"
              >
                {t.questions.changeMode}
              </button>
            </div>
          </div>
          {renderReviewList()}
        </div>
      )}
    </div>
  );
}
