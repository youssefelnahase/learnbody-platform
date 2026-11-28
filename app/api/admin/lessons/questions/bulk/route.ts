import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { parseBulkQuestions, BULK_ADD_FORMAT_HELP } from "@/lib/questions";

const bulkSchema = z.object({
  lessonId: z.string().uuid(),
  text: z.string().min(1).max(100000),
});

/**
 * POST /api/admin/lessons/questions/bulk — paste a whole question bank
 * at once (e.g. an AI-drafted bank after medical review) and insert it.
 *
 * Format (one question per block, blank line between blocks):
 *   <question line>
 *   * <correct option>
 *   <option>
 *   <option>
 *   <option>
 *   Explanation: <optional explanation>
 * Or a "Correct: N" line instead of the "*" marker. Options are
 * inserted exactly as pasted — nothing is shuffled; correct_index is
 * set from the pasted marker. Arabic fields stay empty and can be
 * filled in with Edit afterwards.
 *
 * Blocks that fail to parse are reported and skipped; valid blocks
 * are still inserted. New questions are appended after the current
 * highest sort_order. The full format is in lib/questions.ts
 * (BULK_ADD_FORMAT_HELP) and shown in the admin UI.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid bulk-add payload" }, { status: 400 });
    }
    const { lessonId, text } = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: lesson } = await admin
      .from("lessons")
      .select("id, slug")
      .eq("id", lessonId)
      .maybeSingle();
    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const { questions, errors } = parseBulkQuestions(text);
    if (questions.length === 0) {
      return NextResponse.json(
        { error: "No valid questions found in the pasted text.", errors, formatHelp: BULK_ADD_FORMAT_HELP },
        { status: 400 }
      );
    }

    const { data: maxRow } = await admin
      .from("questions")
      .select("sort_order")
      .eq("lesson_id", lessonId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const startOrder = (maxRow?.sort_order ?? 0) + 1;

    const { error } = await admin.from("questions").insert(
      questions.map((q, idx) => ({
        lesson_id: lessonId,
        question_en: q.question_en,
        question_ar: null,
        options_en: q.options_en,
        options_ar: null,
        correct_index: q.correct_index,
        explanation_en: q.explanation_en,
        explanation_ar: null,
        is_free_preview: false,
        sort_order: startOrder + idx,
      }))
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "bulk_add_questions",
      entityType: "lesson",
      entityId: lessonId,
      details: { slug: lesson.slug, inserted: questions.length, skippedBlocks: errors.length },
    });

    return NextResponse.json({ inserted: questions.length, errors });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to bulk-add questions" }, { status: 500 });
  }
}
