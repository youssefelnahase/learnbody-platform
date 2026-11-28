import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { effectiveStatus } from "@/lib/content-status";
import type { ContentStatus } from "@/lib/types";

const questionInputSchema = z.object({
  question_en: z.string().min(1),
  question_ar: z.string().nullable().optional(),
  options_en: z.array(z.string()).length(4),
  options_ar: z.array(z.string()).length(4).nullable().optional(),
  correct_index: z.number().int().min(0).max(3),
  explanation_en: z.string().default(""),
  explanation_ar: z.string().nullable().optional(),
  is_free_preview: z.boolean().default(false),
});

const flashcardInputSchema = z.object({
  front_en: z.string().min(1),
  front_ar: z.string().nullable().optional(),
  back_en: z.string().min(1),
  back_ar: z.string().nullable().optional(),
  is_free_preview: z.boolean().default(false),
});

const lessonSchema = z.object({
  id: z.string().uuid().optional(),
  module_id: z.string().uuid(),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  title_en: z.string().trim().min(2).max(180),
  title_ar: z.string().trim().max(180).nullable().optional(),
  // v3 §12 — free-access level for this lesson (migration 007).
  access_level: z.enum(["paid", "video_only", "full"]).default("paid"),
  summary_preview_en: z.string().nullable().optional(),
  summary_preview_ar: z.string().nullable().optional(),
  video_duration_sec: z.number().int().min(1).default(60),
  sort_order: z.number().int().min(1).default(1),
  r2_video_key: z.string().nullable().optional(),
  r2_audio_dub_ar_key: z.string().nullable().optional(),
  r2_subtitles_en_key: z.string().nullable().optional(),
  r2_subtitles_ar_key: z.string().nullable().optional(),
  transcript_en: z.string().nullable().optional(),
  transcript_ar: z.string().nullable().optional(),
  status: z.enum(["draft", "in_review", "coming_soon", "published"]).default("draft"),
  summary_en: z.string().nullable().optional(),
  summary_ar: z.string().nullable().optional(),
  summary_points_en: z.array(z.string()).optional(),
  summary_points_ar: z.array(z.string()).optional(),
  r2_pdf_en_key: z.string().nullable().optional(),
  r2_pdf_ar_key: z.string().nullable().optional(),
  questions: z.array(questionInputSchema).optional(),
  flashcards: z.array(flashcardInputSchema).optional(),
});

/**
 * Resolve a lesson's parent course and whether the course has a single
 * lesson. The course status is the single source of truth for visibility:
 * - Single-lesson course: the lesson drives the course — changing the
 *   lesson status mirrors it onto the course (the previous publish-only
 *   sync, extended to every status).
 * - Multi-lesson course: a lesson can never be more visible than its
 *   course, so a requested status above the course status is clamped down.
 */
async function resolveLessonCourse(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  lessonId: string
): Promise<{ courseId: string | null; courseStatus: ContentStatus; singleLesson: boolean }> {
  const { data: lessonRow } = await admin
    .from("lessons")
    .select("id, module_id, modules!inner(course_id)")
    .eq("id", lessonId)
    .maybeSingle();
  const courseId =
    (lessonRow as { modules?: { course_id?: string } } | null)?.modules?.course_id ?? null;
  if (!courseId) return { courseId: null, courseStatus: "draft", singleLesson: false };

  const [{ data: courseRow }, { data: courseModules }] = await Promise.all([
    admin.from("courses").select("status").eq("id", courseId).maybeSingle(),
    admin.from("modules").select("id").eq("course_id", courseId),
  ]);
  const courseStatus = (courseRow?.status as ContentStatus | undefined) ?? "draft";
  const moduleIds = (courseModules ?? []).map((m) => m.id);
  let lessonCount = 0;
  if (moduleIds.length > 0) {
    const { count } = await admin
      .from("lessons")
      .select("id", { count: "exact", head: true })
      .in("module_id", moduleIds);
    lessonCount = count ?? 0;
  }
  return { courseId, courseStatus, singleLesson: lessonCount <= 1 };
}

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const admin = createAdminSupabaseClient();
    if (id) {
      const [{ data: lesson }, { data: assets }, { data: questions }, { data: flashcards }] =
        await Promise.all([
          admin.from("lessons").select("*").eq("id", id).maybeSingle(),
          admin.from("lesson_assets").select("*").eq("lesson_id", id).maybeSingle(),
          admin.from("questions").select("*").eq("lesson_id", id).order("sort_order", { ascending: true }),
          admin.from("flashcards").select("*").eq("lesson_id", id).order("sort_order", { ascending: true }),
        ]);
      return NextResponse.json({ lesson, assets, questions: questions ?? [], flashcards: flashcards ?? [] });
    }

    const [{ data: lessons }, { data: modules }, { data: courses }, { data: questionRows }, { data: flashcardRows }, { data: assetRows }] =
      await Promise.all([
        admin.from("lessons").select("*").order("created_at", { ascending: false }),
        admin.from("modules").select("id, course_id, title_en"),
        admin.from("courses").select("id, slug, title_en, category, status"),
        // v3: question-bank size per lesson (shown as a count indicator).
        admin.from("questions").select("lesson_id"),
        // §14: flashcard count + summary/PDF presence per lesson (the
        // builder checklist and the grouped lessons page use these).
        admin.from("flashcards").select("lesson_id"),
        admin
          .from("lesson_assets")
          .select("lesson_id, summary_en, summary_ar, summary_points_en, summary_points_ar, r2_pdf_en_key, r2_pdf_ar_key"),
      ]);

    const questionCounts: Record<string, number> = {};
    for (const row of questionRows ?? []) {
      const lessonId = (row as { lesson_id?: string }).lesson_id;
      if (lessonId) questionCounts[lessonId] = (questionCounts[lessonId] ?? 0) + 1;
    }

    const flashcardCounts: Record<string, number> = {};
    for (const row of flashcardRows ?? []) {
      const lessonId = (row as { lesson_id?: string }).lesson_id;
      if (lessonId) flashcardCounts[lessonId] = (flashcardCounts[lessonId] ?? 0) + 1;
    }

    const assetPresence: Record<string, { hasSummary: boolean; hasPdf: boolean }> = {};
    for (const row of assetRows ?? []) {
      const a = row as {
        lesson_id?: string;
        summary_en?: string | null;
        summary_ar?: string | null;
        summary_points_en?: string[] | null;
        summary_points_ar?: string[] | null;
        r2_pdf_en_key?: string | null;
        r2_pdf_ar_key?: string | null;
      };
      const lid = a.lesson_id;
      if (!lid) continue;
      assetPresence[lid] = {
        hasSummary: Boolean(
          a.summary_en?.trim() ||
            a.summary_ar?.trim() ||
            (a.summary_points_en ?? []).length > 0 ||
            (a.summary_points_ar ?? []).length > 0
        ),
        hasPdf: Boolean(a.r2_pdf_en_key || a.r2_pdf_ar_key),
      };
    }

    return NextResponse.json({
      lessons: lessons ?? [],
      modules: modules ?? [],
      courses: courses ?? [],
      questionCounts,
      flashcardCounts,
      assetPresence,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load lessons" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const parsed = lessonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lesson" }, { status: 400 });
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const lessonPayload = {
      module_id: d.module_id,
      slug: d.slug,
      title_en: d.title_en,
      title_ar: d.title_ar ?? null,
      summary_preview_en: d.summary_preview_en ?? null,
      summary_preview_ar: d.summary_preview_ar ?? null,
      video_duration_sec: d.video_duration_sec,
      sort_order: d.sort_order,
      r2_video_key: d.r2_video_key ?? null,
      r2_audio_dub_ar_key: d.r2_audio_dub_ar_key ?? null,
      r2_subtitles_en_key: d.r2_subtitles_en_key ?? null,
      r2_subtitles_ar_key: d.r2_subtitles_ar_key ?? null,
      transcript_en: d.transcript_en ?? null,
      transcript_ar: d.transcript_ar ?? null,
      status: d.status,
      access_level: d.access_level,
      ...(d.status === "published"
        ? { medical_reviewed_at: new Date().toISOString(), medical_reviewed_by: actor.id }
        : {}),
    };

    const { data: lesson, error } = await admin
      .from("lessons")
      .insert(lessonPayload)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await admin.from("lesson_assets").insert({
      lesson_id: lesson.id,
      summary_en: d.summary_en ?? null,
      summary_ar: d.summary_ar ?? null,
      summary_points_en: d.summary_points_en ?? [],
      summary_points_ar: d.summary_points_ar ?? [],
      r2_pdf_en_key: d.r2_pdf_en_key ?? null,
      r2_pdf_ar_key: d.r2_pdf_ar_key ?? null,
    });

    if (d.questions?.length) {
      await admin.from("questions").insert(
        d.questions.map((q, idx) => ({ ...q, lesson_id: lesson.id, sort_order: idx + 1 }))
      );
    }

    if (d.flashcards?.length) {
      await admin.from("flashcards").insert(
        d.flashcards.map((f, idx) => ({ ...f, lesson_id: lesson.id, sort_order: idx + 1 }))
      );
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "create_lesson",
      entityType: "lesson",
      entityId: lesson.id,
      details: { slug: lesson.slug, status: lesson.status },
    });

    return NextResponse.json({ lesson });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create lesson" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = (await request.json()) as Record<string, any>;
    const id = String(body?.id || "");
    if (!id) return NextResponse.json({ error: "Missing lesson id" }, { status: 400 });

    const admin = createAdminSupabaseClient();

    // Quick status change shortcut (Draft -> In review -> Published)
    if (body.quickStatus) {
      const requested = z
        .enum(["draft", "in_review", "coming_soon", "published"])
        .parse(body.quickStatus) as ContentStatus;
      const { courseId, courseStatus, singleLesson } = await resolveLessonCourse(admin, id);

      // A lesson can never be more visible than its course (multi-lesson
      // courses); a single-lesson course mirrors the lesson status instead.
      let nextStatus = requested;
      let note: string | null = null;
      if (courseId && !singleLesson) {
        nextStatus = effectiveStatus(requested, courseStatus);
        if (nextStatus !== requested) {
          note = `Lesson status limited to "${nextStatus.replace("_", " ")}" — its course is "${courseStatus.replace("_", " ")}". Publish the course first to make the lesson more visible.`;
        }
      }

      const { data: updated, error } = await admin
        .from("lessons")
        .update({
          status: nextStatus,
          ...(nextStatus === "published"
            ? { medical_reviewed_at: new Date().toISOString(), medical_reviewed_by: actor.id }
            : {}),
        })
        .eq("id", id)
        .select("*, modules!inner(course_id)")
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      // Sync parent course status for single-lesson courses (the lesson
      // drives the course, publishing or unpublishing it).
      if (courseId && singleLesson) {
        await admin.from("courses").update({ status: nextStatus }).eq("id", courseId);
      }

      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: `lesson_status_${nextStatus}`,
        entityType: "lesson",
        entityId: id,
        details: { status: nextStatus },
      });

      return NextResponse.json({ lesson: updated, note });
    }

    const parsed = lessonSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
    }
    const d = parsed.data;

    // Resolve the parent course before applying a status change: a lesson
    // can never be more visible than its course (multi-lesson courses), or
    // drives its single-lesson course (mirror, see resolveLessonCourse).
    let courseIdForSync: string | null = null;
    let singleLessonCourse = false;
    let effectiveLessonStatus = d.status as ContentStatus | undefined;
    let statusNote: string | null = null;
    if (d.status) {
      const resolved = await resolveLessonCourse(admin, id);
      courseIdForSync = resolved.courseId;
      singleLessonCourse = resolved.singleLesson;
      if (resolved.courseId && !resolved.singleLesson) {
        effectiveLessonStatus = effectiveStatus(d.status, resolved.courseStatus);
        if (effectiveLessonStatus !== d.status) {
          statusNote = `Lesson status limited to "${effectiveLessonStatus.replace("_", " ")}" — its course is "${resolved.courseStatus.replace("_", " ")}".`;
        }
      }
    }

    const { data: updated, error } = await admin
      .from("lessons")
      .update({
        ...(d.module_id ? { module_id: d.module_id } : {}),
        ...(d.slug ? { slug: d.slug } : {}),
        ...(d.title_en ? { title_en: d.title_en } : {}),
        ...(d.title_ar !== undefined ? { title_ar: d.title_ar } : {}),
        ...(d.summary_preview_en !== undefined ? { summary_preview_en: d.summary_preview_en } : {}),
        ...(d.summary_preview_ar !== undefined ? { summary_preview_ar: d.summary_preview_ar } : {}),
        ...(d.video_duration_sec !== undefined ? { video_duration_sec: d.video_duration_sec } : {}),
        ...(d.r2_video_key !== undefined ? { r2_video_key: d.r2_video_key } : {}),
        ...(d.r2_audio_dub_ar_key !== undefined ? { r2_audio_dub_ar_key: d.r2_audio_dub_ar_key } : {}),
        ...(d.r2_subtitles_en_key !== undefined ? { r2_subtitles_en_key: d.r2_subtitles_en_key } : {}),
        ...(d.r2_subtitles_ar_key !== undefined ? { r2_subtitles_ar_key: d.r2_subtitles_ar_key } : {}),
        ...(d.transcript_en !== undefined ? { transcript_en: d.transcript_en } : {}),
        ...(d.transcript_ar !== undefined ? { transcript_ar: d.transcript_ar } : {}),
        ...(d.access_level !== undefined ? { access_level: d.access_level } : {}),
        ...(effectiveLessonStatus
          ? {
              status: effectiveLessonStatus,
              ...(effectiveLessonStatus === "published"
                ? { medical_reviewed_at: new Date().toISOString(), medical_reviewed_by: actor.id }
                : {}),
            }
          : {}),
      })
      .eq("id", id)
      .select("*, modules(course_id)")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    // Single-lesson course: the lesson status mirrors onto the course.
    const courseId =
      courseIdForSync ?? (updated as { modules?: { course_id?: string } })?.modules?.course_id;
    if (courseId && singleLessonCourse && effectiveLessonStatus) {
      await admin.from("courses").update({ status: effectiveLessonStatus }).eq("id", courseId);
    }

    if (
      d.summary_en !== undefined ||
      d.summary_ar !== undefined ||
      d.summary_points_en !== undefined ||
      d.summary_points_ar !== undefined ||
      d.r2_pdf_en_key !== undefined ||
      d.r2_pdf_ar_key !== undefined
    ) {
      await admin.from("lesson_assets").upsert(
        {
          lesson_id: id,
          ...(d.summary_en !== undefined ? { summary_en: d.summary_en } : {}),
          ...(d.summary_ar !== undefined ? { summary_ar: d.summary_ar } : {}),
          ...(d.summary_points_en !== undefined ? { summary_points_en: d.summary_points_en } : {}),
          ...(d.summary_points_ar !== undefined ? { summary_points_ar: d.summary_points_ar } : {}),
          ...(d.r2_pdf_en_key !== undefined ? { r2_pdf_en_key: d.r2_pdf_en_key } : {}),
          ...(d.r2_pdf_ar_key !== undefined ? { r2_pdf_ar_key: d.r2_pdf_ar_key } : {}),
        },
        { onConflict: "lesson_id" }
      );
    }

    if (d.questions) {
      await admin.from("questions").delete().eq("lesson_id", id);
      if (d.questions.length > 0) {
        await admin.from("questions").insert(
          d.questions.map((q, idx) => ({ ...q, lesson_id: id, sort_order: idx + 1 }))
        );
      }
    }

    if (d.flashcards) {
      await admin.from("flashcards").delete().eq("lesson_id", id);
      if (d.flashcards.length > 0) {
        await admin.from("flashcards").insert(
          d.flashcards.map((f, idx) => ({ ...f, lesson_id: id, sort_order: idx + 1 }))
        );
      }
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "update_lesson",
      entityType: "lesson",
      entityId: id,
      details: { status: effectiveLessonStatus ?? d.status },
    });

    return NextResponse.json({ lesson: updated, note: statusNote });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update lesson" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const admin = createAdminSupabaseClient();
    const { error } = await admin.from("lessons").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "delete_lesson",
      entityType: "lesson",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete lesson" }, { status: 500 });
  }
}
