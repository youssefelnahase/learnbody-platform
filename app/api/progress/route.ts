import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const progressSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("video"),
    courseId: z.string().uuid(),
    lessonId: z.string().uuid(),
    watchedPct: z.number().int().min(0).max(100),
  }),
  z.object({
    type: z.literal("question"),
    courseId: z.string().uuid(),
    lessonId: z.string().uuid(),
    questionId: z.string().uuid(),
    selectedIndex: z.number().int().min(0).max(3),
    isCorrect: z.boolean(),
  }),
  z.object({
    type: z.literal("flashcard"),
    courseId: z.string().uuid(),
    lessonId: z.string().uuid(),
    flashcardId: z.string().uuid(),
    status: z.enum(["known", "learning"]),
  }),
]);

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = progressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid progress payload" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const data = parsed.data;

    if (data.type === "question") {
      await admin.from("user_question_progress").upsert(
        {
          user_id: user.id,
          lesson_id: data.lessonId,
          question_id: data.questionId,
          selected_index: data.selectedIndex,
          is_correct: data.isCorrect,
          answered_at: new Date().toISOString(),
        },
        { onConflict: "user_id,question_id" }
      );
    } else if (data.type === "flashcard") {
      const { data: existingCard } = await admin
        .from("user_flashcard_progress")
        .select("review_count")
        .eq("user_id", user.id)
        .eq("flashcard_id", data.flashcardId)
        .maybeSingle();

      await admin.from("user_flashcard_progress").upsert(
        {
          user_id: user.id,
          lesson_id: data.lessonId,
          flashcard_id: data.flashcardId,
          status: data.status,
          review_count: (existingCard?.review_count ?? 0) + 1,
          reviewed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,flashcard_id" }
      );
    }

    // Recompute aggregated lesson_progress row
    const [{ data: existingLp }, { data: qProg }, { data: fcProg }, { count: totalQ }, { count: totalFc }] =
      await Promise.all([
        admin
          .from("lesson_progress")
          .select("*")
          .eq("user_id", user.id)
          .eq("lesson_id", data.lessonId)
          .maybeSingle(),
        admin
          .from("user_question_progress")
          .select("is_correct")
          .eq("user_id", user.id)
          .eq("lesson_id", data.lessonId),
        admin
          .from("user_flashcard_progress")
          .select("status")
          .eq("user_id", user.id)
          .eq("lesson_id", data.lessonId),
        admin.from("questions").select("id", { count: "exact", head: true }).eq("lesson_id", data.lessonId),
        admin.from("flashcards").select("id", { count: "exact", head: true }).eq("lesson_id", data.lessonId),
      ]);

    const questionsAnswered = (qProg ?? []).length;
    const questionsCorrect = (qProg ?? []).filter((r) => r.is_correct).length;
    const flashcardsReviewed = (fcProg ?? []).length;
    const flashcardsKnown = (fcProg ?? []).filter((r) => r.status === "known").length;
    const videoWatchedPct =
      data.type === "video"
        ? Math.max(existingLp?.video_watched_pct ?? 0, data.watchedPct)
        : (existingLp?.video_watched_pct ?? 0);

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
          course_id: data.courseId,
          lesson_id: data.lessonId,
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

    return NextResponse.json({ progress: savedProgress });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save progress" },
      { status: 500 }
    );
  }
}
