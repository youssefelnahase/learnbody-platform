"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Check, GraduationCap, RotateCcw, X } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { pickLocalized } from "@/lib/i18n";
import { shuffledOptionOrder } from "@/lib/questions";
import type { ExamQuestionPublic } from "@/lib/exam";
import { CertificateDownloadButton } from "@/components/CertificateDownloadButton";

export interface FinalExamQuizProps {
  moduleId: string;
  moduleTitle: string;
  questions: ExamQuestionPublic[];
  passPct: number;
  backHref: string;
  /** The student already passed this module before (retakes allowed). */
  alreadyPassed: boolean;
  certificateId: string | null;
}

type Phase = "intro" | "quiz" | "result";

interface ReviewItem {
  question_id: string;
  lesson_id: string;
  lesson_title_en: string;
  lesson_title_ar: string | null;
  question_en: string;
  question_ar: string | null;
  options_en: string[];
  options_ar: string[] | null;
  selected_index: number | null;
  correct_index: number;
  correct: boolean;
  explanation_en: string;
  explanation_ar: string | null;
}

interface ExamResult {
  score: number;
  total: number;
  pct: number;
  passed: boolean;
  passPct: number;
  review: ReviewItem[];
  reviseLessons: Array<{ id: string; title_en: string; title_ar: string | null; slug: string }>;
  certificate: { id: string; downloadUrl: string } | null;
  certificateError: string | null;
}

function fill(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    template
  );
}

/**
 * v3 Phase 3 — the module final exam. Exam mode only: one question at
 * a time, options shuffled per attempt, NO correct/wrong feedback while
 * answering. Submit sends only the picked options; the server scores
 * the attempt, and the result screen (score, pass/fail, per-question
 * review with explanations and the lesson each question came from)
 * comes back from the server.
 */
export function FinalExamQuiz({
  moduleId,
  moduleTitle,
  questions,
  passPct,
  backHref,
  alreadyPassed,
  certificateId,
}: FinalExamQuizProps) {
  const { locale, t, localizeHref } = useI18n();
  const [phase, setPhase] = useState<Phase>("intro");
  const [attemptKey, setAttemptKey] = useState(0);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [saveState, setSaveState] = useState<"idle" | "saving" | "failed">("idle");
  const [result, setResult] = useState<ExamResult | null>(null);

  // Options are shuffled once per attempt; the client maps the picked
  // display position back to the ORIGINAL option index before sending.
  const shuffleByQ = useMemo(() => {
    const map: Record<string, number[]> = {};
    for (const q of questions) {
      map[q.id] = shuffledOptionOrder(q.options_en.length);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptKey, questions]);

  const startExam = () => {
    setPhase("quiz");
    setAttemptKey((k) => k + 1);
    setIndex(0);
    setAnswers({});
    setResult(null);
    setSaveState("idle");
  };

  const submitExam = async () => {
    setSaveState("saving");
    try {
      const res = await fetch("/api/exams/attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moduleId,
          questionIds: questions.map((q) => q.id),
          answers: Object.entries(answers).map(([question_id, selected_index]) => ({
            question_id,
            selected_index,
          })),
        }),
      });
      const data = (await res.json()) as ExamResult & { error?: string };
      if (!res.ok) {
        setSaveState("failed");
        return;
      }
      setResult(data);
      setPhase("result");
      setSaveState("idle");
    } catch {
      setSaveState("failed");
    }
  };

  if (questions.length === 0) {
    return (
      <div className="space-y-6">
        <Link
          href={localizeHref(backHref)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1B3A5C] hover:text-[#0F2640]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.exam.backToModule}
        </Link>
        <div className="lb-card p-8 text-center text-sm text-[#5A6B7C]">{t.exam.noQuestions}</div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === questions.length;
  const current = questions[index];
  const currentSelected = current ? answers[current.id] : undefined;
  const currentAnswered = typeof currentSelected === "number";

  const renderOptions = (q: ExamQuestionPublic) => {
    const qTitle = pickLocalized(locale, q.question_en, q.question_ar);
    const rawOptions =
      locale === "ar" && q.options_ar && q.options_ar.length === q.options_en.length
        ? q.options_ar
        : q.options_en;
    const order = shuffleByQ[q.id] ?? q.options_en.map((_, i) => i);
    const displayed = order.map((origIdx) => ({ origIdx, text: rawOptions[origIdx] ?? "" }));
    const selected = answers[q.id];
    const lessonTitle = pickLocalized(locale, q.lesson_title_en, q.lesson_title_ar);

    return (
      <div className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-wide text-[#C9A84C]">
          {lessonTitle.text}
        </p>
        <h3 className="text-lg sm:text-xl font-bold text-[#0F2640]">{qTitle.text}</h3>
        <div className="space-y-2.5">
          {displayed.map(({ origIdx, text }) => {
            const isPicked = selected === origIdx;
            return (
              <button
                key={origIdx}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: origIdx }))}
                className={`w-full rounded-[12px] border px-4 py-3 text-sm sm:text-base text-start cursor-pointer transition ${
                  isPicked
                    ? "border-[#1B3A5C] bg-[#1B3A5C]/8 text-[#0F2640] font-semibold"
                    : "border-slate-200 bg-[#F5F0E8]/60 hover:border-[#1B3A5C] text-[#1E293B]"
                }`}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={localizeHref(backHref)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1B3A5C] hover:text-[#0F2640]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.exam.backToModule}
        </Link>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-wide text-[#C9A84C]">{moduleTitle}</p>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2640]">{t.exam.title}</h1>
        <p className="text-sm text-[#5A6B7C]">
          {fill(t.exam.questionsCount, { n: questions.length })}
          {" • "}
          {fill(t.exam.passMark, { pct: passPct })}
        </p>
      </div>

      {/* Intro */}
      {phase === "intro" && (
        <div className="lb-card border border-slate-100 p-6 sm:p-8 space-y-4">
          <span className="h-12 w-12 rounded-full bg-[#0F2640] text-[#C9A84C] flex items-center justify-center">
            <GraduationCap className="h-6 w-6" />
          </span>
          <p className="text-sm leading-relaxed text-[#1E293B]">{t.exam.intro}</p>
          <ul className="text-sm text-[#5A6B7C] space-y-1.5 list-disc ps-5">
            <li>{fill(t.exam.questionsCount, { n: questions.length })}</li>
            <li>{fill(t.exam.passMark, { pct: passPct })}</li>
            <li>{t.exam.noFeedbackNote}</li>
            <li>{t.exam.retakeNote}</li>
          </ul>
          {alreadyPassed && certificateId && (
            <div className="rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 px-4 py-3 space-y-2">
              <p className="text-sm font-bold text-[#047857]">{t.exam.alreadyPassed}</p>
              <p className="text-sm text-[#5A6B7C]">{t.exam.alreadyPassedDesc}</p>
              <CertificateDownloadButton certificateId={certificateId} />
            </div>
          )}
          <button
            type="button"
            onClick={startExam}
            className="lb-btn-gold h-11 px-6 text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <GraduationCap className="h-5 w-5" />
            {alreadyPassed ? t.exam.retake : t.exam.startExam}
          </button>
        </div>
      )}

      {/* Quiz — one question at a time, no feedback while answering */}
      {phase === "quiz" && current && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 text-xs font-semibold text-[#5A6B7C]">
            <span className="font-latin">
              {fill(t.exam.questionOf, { x: index + 1, y: questions.length })}
            </span>
            <span className="font-latin">
              {answeredCount} / {questions.length}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-[#C9A84C] transition-all"
              style={{ width: `${((index + (currentAnswered ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>

          {questions.length > 1 && (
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

          <div className="lb-card p-6 border border-slate-100">{renderOptions(current)}</div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="lb-btn-outline-navy h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
            >
              {t.exam.previous}
            </button>
            {index < questions.length - 1 ? (
              <button
                type="button"
                disabled={!currentAnswered}
                onClick={() => setIndex((i) => i + 1)}
                className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
              >
                {t.exam.next}
              </button>
            ) : (
              <button
                type="button"
                disabled={!allAnswered || saveState === "saving"}
                onClick={submitExam}
                className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-50"
              >
                {saveState === "saving" ? t.exam.saving : t.exam.submitExam}
              </button>
            )}
          </div>
          {!allAnswered && (
            <p className="text-xs text-[#5A6B7C] text-center">
              {index === questions.length - 1 ? t.exam.answerAllFirst : t.exam.selectAnswerFirst}
            </p>
          )}
          {saveState === "failed" && (
            <p className="text-xs font-medium text-red-600 text-center">
              {t.exam.attemptSaveFailed}
            </p>
          )}
        </div>
      )}

      {/* Result */}
      {phase === "result" && result && (
        <div className="space-y-6">
          <div
            className={`lb-card border p-6 sm:p-8 text-center space-y-3 ${
              result.passed ? "border-[#10B981]/40" : "border-slate-100"
            }`}
          >
            <span
              className={`mx-auto h-14 w-14 rounded-full flex items-center justify-center ${
                result.passed ? "bg-[#10B981]/15 text-[#047857]" : "bg-red-50 text-red-600"
              }`}
            >
              {result.passed ? <Award className="h-7 w-7" /> : <X className="h-7 w-7" />}
            </span>
            <p className="text-lg font-extrabold text-[#0F2640]">
              {result.passed ? t.exam.passed : t.exam.failed}
            </p>
            <p className="text-4xl font-extrabold text-[#0F2640] font-latin">
              {result.score} / {result.total}
            </p>
            <p className="text-sm font-bold text-[#C9A84C] font-latin">
              {fill(t.exam.percentCorrect, { pct: result.pct })}
            </p>
            <p className="text-sm text-[#5A6B7C]">
              {fill(t.exam.youScored, { score: result.score, total: result.total })}
              {" — "}
              {fill(t.exam.passMark, { pct: result.passPct })}
            </p>

            {result.passed && (
              <div className="space-y-3 pt-2">
                <p className="text-sm font-bold text-[#047857]">{t.exam.certificateReady}</p>
                {result.certificate ? (
                  <CertificateDownloadButton certificateId={result.certificate.id} />
                ) : (
                  <p className="text-xs font-medium text-red-600">
                    {result.certificateError
                      ? fill(t.exam.certificateError, { error: result.certificateError })
                      : t.exam.certificateErrorGeneric}
                  </p>
                )}
              </div>
            )}

            {!result.passed && result.reviseLessons.length > 0 && (
              <div className="rounded-xl bg-[#F5F0E8] px-4 py-3 text-start">
                <p className="text-sm font-bold text-[#0F2640]">{t.exam.reviseLessons}</p>
                <ul className="mt-1 space-y-1">
                  {result.reviseLessons.map((l) => (
                    <li key={l.id} className="text-sm text-[#5A6B7C]">
                      • {pickLocalized(locale, l.title_en, l.title_ar).text}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
              <button
                type="button"
                onClick={startExam}
                className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                {t.exam.retake}
              </button>
              <Link
                href={localizeHref(backHref)}
                className="lb-btn-outline-navy h-10 px-5 text-xs inline-flex items-center cursor-pointer"
              >
                {t.exam.backToModule}
              </Link>
            </div>
          </div>

          {/* Per-question review with explanations + lesson */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-[#0F2640]">{t.exam.reviewAnswers}</h3>
            {result.review.map((item, qi) => {
              const qTitle = pickLocalized(locale, item.question_en, item.question_ar);
              const explanation = pickLocalized(locale, item.explanation_en, item.explanation_ar);
              const lessonTitle = pickLocalized(locale, item.lesson_title_en, item.lesson_title_ar);
              const rawOptions =
                locale === "ar" && item.options_ar && item.options_ar.length === item.options_en.length
                  ? item.options_ar
                  : item.options_en;
              return (
                <div key={item.question_id} className="lb-card border border-slate-100 p-5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-[#0F2640]">
                      {qi + 1}. {qTitle.text}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        item.correct ? "bg-[#10B981]/15 text-[#047857]" : "bg-red-100 text-red-700"
                      }`}
                    >
                      {typeof item.selected_index === "number"
                        ? item.correct
                          ? t.exam.correct
                          : t.exam.incorrect
                        : t.exam.notAnswered}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#C9A84C]">{lessonTitle.text}</p>
                  <p className="text-xs text-[#5A6B7C]">
                    {t.exam.yourAnswer}:{" "}
                    {typeof item.selected_index === "number"
                      ? rawOptions[item.selected_index] ?? "—"
                      : t.exam.notAnswered}
                    {" • "}
                    {t.exam.correctAnswer}: {rawOptions[item.correct_index] ?? ""}
                  </p>
                  {explanation.text && (
                    <p className="text-sm text-[#1E293B]">
                      <span className="font-bold">{t.exam.explanation}: </span>
                      {explanation.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
