import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { scoreAttempt } from "@/lib/questions";

const attemptSchema = z.object({
  courseId: z.string().uuid(),
  lessonId: z.string().uuid(),
  mode: z.enum(["exam", "study"]),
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
 * POST /api/questions/attempt — save one finished quiz attempt.
 *
 * The client sends only which option it picked per question; the score
 * is recomputed here from the database rows, so a tampered client
 * cannot inflate it. The attempt is written to `question_attempts`
 * (migration 005), the per-question rows go to `user_question_progress`,
 * and the aggregated `lesson_progress` row is recomputed the same way
 * /api/progress does it. Reveal mode never calls this route (it shows
 * the answers upfront and is not scored).
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = attemptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid attempt payload" }, { status: 400 });
    }
    const { courseId, lessonId, mode, answers } = parsed.data;
    const admin = createAdminSupabaseClient();

    // Resolve the lesson and its module, and load the bank rows.
    const { data: lessonRow } = await admin
      .from("lessons")
      .select("id, module_id")
      .eq("id", lessonId)
      .maybeSingle();
    if (!lessonRow) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const { data: moduleRow } = await admin
      .from("modules")
      .select("course_id")
      .eq("id", lessonRow.module_id)
      .maybeSingle();
    const moduleCourseId = (moduleRow as { course_id?: string } | null)?.course_id ?? courseId;

    const { data: qRows } = await admin
      .from("questions")
      .select("id, lesson_id, correct_index, options_en")
      .eq("lesson_id", lessonId)
      .order("sort_order", { ascending: true });
    const questions = (qRows ?? []) as Array<{
      id: string;
      lesson_id: string;
      question_en: string;
      question_ar: string | null;
      options_en: string[];
      options_ar: string[] | null;
      correct_index: number;
      explanation_en: string;
      explanation_ar: string | null;
      is_free_preview: boolean;
      sort_order: number;
    }>;

    // Every answered question must belong to this lesson.
    const bankIds = new Set(questions.map((q) => q.id));
    if (answers.some((a) => !bankIds.has(a.question_id))) {
      return NextResponse.json({ error: "One or more answers are not from this lesson" }, { status: 400 });
    }

    // Access: module owners (or admins) may attempt the whole bank;
    // everyone else may only attempt free-preview questions.
    const isAdmin = Boolean(user.role);
    let hasAccess = isAdmin;
    if (!hasAccess) {
      const { data: purchaseRows } = await admin
        .from("purchases")
        .select("id")
        .eq("user_id", user.id)
        .in("status", ["paid", "manual_grant"])
        .or(`course_id.eq.${moduleCourseId},lesson_id.eq.${lessonId}`);
      hasAccess = (purchaseRows ?? []).length > 0;
    }
    if (!hasAccess) {
      const previewIds = new Set(questions.filter((q) => q.is_free_preview).map((q) => q.id));
      if (answers.some((a) => !previewIds.has(a.question_id))) {
        return NextResponse.json(
          { error: "This question bank is locked — buy the module to attempt all questions" },
          { status: 403 }
        );
      }
    }

    const { score, total, scored } = scoreAttempt(answers, questions);

    // 1) Record the attempt (migration 005 table).
    const { error: attemptError } = await admin.from("question_attempts").insert({
      user_id: user.id,
      lesson_id: lessonId,
      mode,
      score,
      total,
      answers: scored,
    });
    if (attemptError) {
      return NextResponse.json(
        { error: `Failed to save attempt: ${attemptError.message}` },
        { status: 500 }
      );
    }

    // 2) Per-question progress rows (upsert — re-answering overwrites).
    for (const a of scored) {
      await admin.from("user_question_progress").upsert(
        {
          user_id: user.id,
          lesson_id: lessonId,
          question_id: a.question_id,
          selected_index: a.selected_index,
          is_correct: a.correct,
          answered_at: new Date().toISOString(),
        },
        { onConflict: "user_id,question_id" }
      );
    }

    // 3) Recompute the aggregated lesson_progress row (same rule as
    // /api/progress: completed needs 80% video + all questions + all
    // flashcards answered).
    const [{ data: existingLp }, { data: qProg }, { data: fcProg }, { count: totalQ }, { count: totalFc }] =
      await Promise.all([
        admin
          .from("lesson_progress")
          .select("*")
          .eq("user_id", user.id)
          .eq("lesson_id", lessonId)
          .maybeSingle(),
        admin
          .from("user_question_progress")
          .select("is_correct")
          .eq("user_id", user.id)
          .eq("lesson_id", lessonId),
        admin
          .from("user_flashcard_progress")
          .select("status")
          .eq("user_id", user.id)
          .eq("lesson_id", lessonId),
        admin.from("questions").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId),
        admin.from("flashcards").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId),
      ]);

    const questionsAnswered = (qProg ?? []).length;
    const questionsCorrect = (qProg ?? []).filter((r) => r.is_correct).length;
    const flashcardsReviewed = (fcProg ?? []).length;
    const flashcardsKnown = (fcProg ?? []).filter((r) => r.status === "known").length;
    const videoWatchedPct = existingLp?.video_watched_pct ?? 0;
    const completed =
      videoWatchedPct >= 80 &&
      questionsAnswered >= (totalQ ?? 0) &&
      flashcardsReviewed >= (totalFc ?? 0) &&
      (totalQ ?? 0) > 0;

    const { data: savedProgress } = await admin
      .from("lesson_progress")
      .upsert(
        {
          user_id: user.id,
          course_id: moduleCourseId,
          lesson_id: lessonId,
          questions_answered: questionsAnswered,
          questions_correct: questionsCorrect,
          flashcards_reviewed: flashcardsReviewed,
          flashcards_known: flashcardsKnown,
          video_watched_pct: videoWatchedPct,
          completed,
          last_accessed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,lesson_id" }
      )
      .select("*")
      .single();

    return NextResponse.json({ score, total, progress: savedProgress });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save attempt" },
      { status: 500 }
    );
  }
}
