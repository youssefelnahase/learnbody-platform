import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { scoreAttempt } from "@/lib/questions";
import {
  buildCertificateUpsertRow,
  certificateDisplayName,
  certificateR2Key,
  examGate,
  examPassed,
  lessonsToRevise,
  EXAM_PASS_PCT_DEFAULT,
} from "@/lib/exam";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
import { putR2Object, signR2GetUrl } from "@/lib/r2";
import { pickLocalized } from "@/lib/i18n";
import { isModuleFullyFree } from "@/lib/access";
import type { Question } from "@/lib/types";

const attemptSchema = z.object({
  moduleId: z.string().uuid(),
  /** The exam-set question ids the page served (shuffled, capped). */
  questionIds: z.array(z.string().uuid()).min(1).max(200),
  answers: z
    .array(
      z.object({
        question_id: z.string().uuid(),
        selected_index: z.number().int().min(0).max(3),
      })
    )
    .min(1)
    .max(200),
});

/**
 * POST /api/exams/attempt — save one finished final-exam attempt.
 *
 * The client sends only which option it picked per question plus the
 * exam-set ids the page served; the score is recomputed here from the
 * database rows, so a tampered client cannot inflate it. The route
 * enforces, server-side: module ownership, the 90% completion gate,
 * and the exact exam-set size (the submitted set must be exactly N =
 * min(exam_question_count, bank size) distinct questions from this
 * module's bank — a client may not shrink the set to cherry-pick).
 *
 * On passing, the certificate PDF is generated server-side, stored in
 * the private R2 bucket, and the `certificates` row is upserted on the
 * UNIQUE (user_id, module_id) key — re-passing re-issues the same row.
 * If certificate generation fails, the attempt is still saved and the
 * response reports passed: true with certificate: null, so a passing
 * student is never told they failed because of a storage error.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = attemptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid exam attempt payload" }, { status: 400 });
    }
    const { moduleId, questionIds, answers } = parsed.data;
    const admin = createAdminSupabaseClient();

    // Resolve the module and its exam config.
    const { data: courseRow } = await admin
      .from("courses")
      .select("id, slug, title_en, title_ar, status, exam_question_count, exam_pass_pct, access_level")
      .eq("id", moduleId)
      .maybeSingle();
    if (!courseRow) {
      return NextResponse.json({ error: "Module not found" }, { status: 404 });
    }
    const passPct =
      typeof courseRow.exam_pass_pct === "number" ? courseRow.exam_pass_pct : EXAM_PASS_PCT_DEFAULT;
    const examQuestionCount =
      typeof courseRow.exam_question_count === "number" ? courseRow.exam_question_count : null;

    const { data: subjectsRaw } = await admin
      .from("modules")
      .select("id")
      .eq("course_id", moduleId)
      .order("sort_order", { ascending: true });
    const subjectIds = (subjectsRaw ?? []).map((s) => s.id);
    const { data: lessonRows } = await admin
      .from("lessons")
      .select("id, slug, title_en, title_ar")
      .in("module_id", subjectIds.length > 0 ? subjectIds : ["00000000-0000-0000-0000-000000000000"])
      .eq("status", "published")
      .order("sort_order", { ascending: true });
    const lessons = (lessonRows ?? []) as Array<{
      id: string;
      slug: string;
      title_en: string;
      title_ar: string | null;
    }>;
    const lessonIds = lessons.map((l) => l.id);
    const lessonById = new Map(lessons.map((l) => [l.id, l]));

    // Access: module owners (or admins) only — v3 §12: a fully-free
    // module's exam is open too (the 90% gate below still applies).
    const isAdmin = Boolean(user.role);
    const isModuleFree = isModuleFullyFree(courseRow as { access_level?: string });
    if (!isAdmin && !isModuleFree) {
      const { data: purchaseRows } = await admin
        .from("purchases")
        .select("id")
        .eq("user_id", user.id)
        .in("status", ["paid", "manual_grant"])
        .eq("course_id", moduleId);
      if ((purchaseRows ?? []).length === 0) {
        return NextResponse.json(
          { error: "Buy the module to take its final exam" },
          { status: 403 }
        );
      }
    }

    // The 90% gate, enforced server-side (same rule as the exam page).
    const { data: progressRows } = await admin
      .from("lesson_progress")
      .select("lesson_id, completed")
      .eq("user_id", user.id)
      .in("lesson_id", lessonIds.length > 0 ? lessonIds : ["00000000-0000-0000-0000-000000000000"]);
    const completedCount = ((progressRows ?? []) as Array<{ completed: boolean }>).filter(
      (p) => p.completed
    ).length;
    const gate = examGate(completedCount, lessons.length);
    if (!gate.unlocked) {
      return NextResponse.json(
        {
          error: `Complete at least 90% of the lessons to take the final exam (${gate.completedCount}/${gate.totalCount} completed)`,
        },
        { status: 403 }
      );
    }

    // The whole bank across the module's published lessons.
    const { data: qRows } = await admin
      .from("questions")
      .select("*")
      .in("lesson_id", lessonIds.length > 0 ? lessonIds : ["00000000-0000-0000-0000-000000000000"])
      .order("sort_order", { ascending: true });
    const bank = (qRows ?? []).map((q) => ({
      ...(q as Question),
      options_en: Array.isArray(q.options_en) ? q.options_en : [],
      options_ar: Array.isArray(q.options_ar) ? q.options_ar : null,
    }));
    if (bank.length === 0) {
      return NextResponse.json(
        { error: "This module has no exam questions yet" },
        { status: 400 }
      );
    }

    // The submitted set must be exactly the expected exam size, all
    // distinct, all from this module's bank.
    const bankById = new Map(bank.map((q) => [q.id, q]));
    const expectedN = Math.min(
      examQuestionCount && examQuestionCount > 0 ? examQuestionCount : bank.length,
      bank.length
    );
    const distinctIds = [...new Set(questionIds)];
    if (distinctIds.length !== questionIds.length || questionIds.length !== expectedN) {
      return NextResponse.json(
        { error: `The exam set must contain exactly ${expectedN} questions from this module` },
        { status: 400 }
      );
    }
    if (questionIds.some((id) => !bankById.has(id))) {
      return NextResponse.json(
        { error: "One or more questions are not from this module" },
        { status: 400 }
      );
    }
    const examSet = questionIds.map((id) => bankById.get(id) as Question);
    const examSetIds = new Set(questionIds);
    const distinctAnswers = [...new Map(answers.map((a) => [a.question_id, a])).values()];
    if (distinctAnswers.length !== answers.length) {
      return NextResponse.json({ error: "Duplicate answers" }, { status: 400 });
    }
    if (answers.some((a) => !examSetIds.has(a.question_id))) {
      return NextResponse.json(
        { error: "One or more answers are not from this exam set" },
        { status: 400 }
      );
    }

    const { score, total, scored } = scoreAttempt(answers, examSet);
    const passed = examPassed(score, total, passPct);
    const questionLesson = new Map(bank.map((q) => [q.id, q.lesson_id]));
    const storedAnswers = scored.map((a) => ({
      question_id: a.question_id,
      lesson_id: questionLesson.get(a.question_id) ?? "",
      selected_index: a.selected_index,
      correct: a.correct,
    }));

    // 1) Record the attempt (migration 006 table).
    const { data: attemptRow, error: attemptError } = await admin
      .from("exam_attempts")
      .insert({
        user_id: user.id,
        module_id: moduleId,
        score,
        total,
        passed,
        answers: storedAnswers,
      })
      .select("id")
      .single();
    if (attemptError || !attemptRow) {
      const msg = attemptError?.message ?? "Failed to save attempt";
      const missingTable =
        /exam_attempts/i.test(msg) && /does not exist|relation|Could not find/i.test(msg);
      return NextResponse.json(
        {
          error: missingTable
            ? "Final-exam tables are not set up yet (apply migration 006_exam_certificates.sql in Supabase first)"
            : `Failed to save attempt: ${msg}`,
        },
        { status: 500 }
      );
    }

    // Per-question review (with explanations + the lesson each question
    // came from), built from the server-side bank rows.
    const answerById = new Map(answers.map((a) => [a.question_id, a.selected_index]));
    const review = examSet.map((q) => {
      const lesson = lessonById.get(q.lesson_id);
      const selected = answerById.get(q.id);
      return {
        question_id: q.id,
        lesson_id: q.lesson_id,
        lesson_title_en: lesson?.title_en ?? "",
        lesson_title_ar: lesson?.title_ar ?? null,
        question_en: q.question_en,
        question_ar: q.question_ar,
        options_en: q.options_en,
        options_ar: q.options_ar,
        selected_index: typeof selected === "number" ? selected : null,
        correct_index: q.correct_index,
        correct: typeof selected === "number" ? selected === q.correct_index : false,
        explanation_en: q.explanation_en,
        explanation_ar: q.explanation_ar,
      };
    });

    const reviseLessonIds = lessonsToRevise(scored, questionLesson);
    const reviseLessons = reviseLessonIds.map((id) => {
      const lesson = lessonById.get(id);
      return {
        id,
        title_en: lesson?.title_en ?? "",
        title_ar: lesson?.title_ar ?? null,
        slug: lesson?.slug ?? "",
      };
    });

    // 2) On passing: generate the certificate PDF, store it in private
    // R2, and upsert the certificate row (one per module per student).
    let certificate: { id: string; downloadUrl: string } | null = null;
    let certificateError: string | null = null;
    if (passed) {
      try {
        const studentName = certificateDisplayName(user.name, user.email);
        const moduleTitle = pickLocalized("en", courseRow.title_en, courseRow.title_ar).text;
        const certificateId = crypto.randomUUID();
        const issuedAt = new Date();
        const pdfBytes = await buildCertificatePdf({
          studentName,
          moduleTitle,
          issuedAt,
          certificateId,
        });
        const r2Key = certificateR2Key(user.id, courseRow.slug as string, issuedAt);
        await putR2Object(r2Key, pdfBytes, "application/pdf");
        const { row, onConflict } = buildCertificateUpsertRow({
          userId: user.id,
          moduleId,
          examAttemptId: attemptRow.id as string,
          studentName,
          r2PdfKey: r2Key,
          issuedAt,
        });
        const { data: certRow, error: certError } = await admin
          .from("certificates")
          .upsert({ ...row, id: certificateId }, { onConflict })
          .select("id")
          .single();
        if (certError || !certRow) {
          throw new Error(certError?.message ?? "Failed to save certificate");
        }
        const downloadUrl = await signR2GetUrl(
          r2Key,
          900,
          `learnbody-certificate-${courseRow.slug}.pdf`
        );
        certificate = { id: certRow.id as string, downloadUrl };
      } catch (err) {
        certificateError =
          err instanceof Error ? err.message : "Failed to generate the certificate PDF";
      }
    }

    return NextResponse.json({
      attemptId: attemptRow.id,
      score,
      total,
      pct: total > 0 ? Math.round((score / total) * 100) : 0,
      passed,
      passPct,
      review,
      reviseLessons,
      certificate,
      certificateError,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save exam attempt" },
      { status: 500 }
    );
  }
}
