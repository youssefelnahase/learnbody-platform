import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const accessLevelSchema = z.enum(["paid", "video_only", "full"]);

const courseSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  title_en: z.string().trim().min(2).max(160),
  title_ar: z.string().trim().max(160).nullable().optional(),
  description_en: z.string().trim().max(2000).default(""),
  description_ar: z.string().trim().max(2000).nullable().optional(),
  // §14 — module thumbnail (R2 key), edited in the module builder.
  thumbnail_key: z.string().trim().max(500).nullable().optional(),
  // §14 — the module form no longer shows a category (a module spans
  // subjects). The column stays in the DB; new modules default to it.
  category: z.enum(["physiology", "anatomy", "internal", "cardiology", "pharma"]).default("physiology"),
  level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  price_egp: z.number().int().min(0).default(75),
  old_price_egp: z.number().int().min(0).nullable().optional(),
  badge: z.enum(["bestseller", "new", "coming_soon"]).nullable().optional(),
  status: z.enum(["draft", "in_review", "coming_soon", "published"]).default("draft"),
  learning_outcomes_en: z.array(z.string()).default([]),
  learning_outcomes_ar: z.array(z.string()).default([]),
  // v3 Phase 3 — final-exam config (migration 006). NULL count = the
  // whole available bank; pass mark defaults to 75% (decided).
  exam_question_count: z.number().int().min(1).max(200).nullable().optional(),
  exam_pass_pct: z.number().int().min(1).max(100).default(75),
  // v3 §12 — free-access level for the whole module (migration 007).
  access_level: accessLevelSchema.default("paid"),
});

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    // §14 — module builder payload: one module with its subjects, its
    // lessons and the per-lesson content counts the publish checklist
    // needs (questions, flashcards, summary/PDF presence).
    if (id) {
      const { data: course } = await admin
        .from("courses")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (!course) return NextResponse.json({ error: "Module not found" }, { status: 404 });

      const { data: modules } = await admin
        .from("modules")
        .select("*")
        .eq("course_id", id)
        .order("sort_order", { ascending: true });
      const moduleIds = (modules ?? []).map((m) => m.id);

      let lessons: Array<Record<string, unknown>> = [];
      let questionCounts: Record<string, number> = {};
      let flashcardCounts: Record<string, number> = {};
      let assetPresence: Record<string, { hasSummary: boolean; hasPdf: boolean }> = {};
      if (moduleIds.length > 0) {
        const [{ data: lessonRows }, { data: qRows }, { data: fRows }, { data: assetRows }] =
          await Promise.all([
            admin
              .from("lessons")
              .select("*")
              .in("module_id", moduleIds)
              .order("sort_order", { ascending: true }),
            admin.from("questions").select("lesson_id"),
            admin.from("flashcards").select("lesson_id"),
            admin
              .from("lesson_assets")
              .select("lesson_id, summary_en, summary_ar, summary_points_en, summary_points_ar, r2_pdf_en_key, r2_pdf_ar_key"),
          ]);
        lessons = (lessonRows ?? []) as Array<Record<string, unknown>>;
        const lessonIds = new Set(lessons.map((l) => String(l.id)));
        for (const row of qRows ?? []) {
          const lid = (row as { lesson_id?: string }).lesson_id;
          if (lid && lessonIds.has(lid)) questionCounts[lid] = (questionCounts[lid] ?? 0) + 1;
        }
        for (const row of fRows ?? []) {
          const lid = (row as { lesson_id?: string }).lesson_id;
          if (lid && lessonIds.has(lid)) flashcardCounts[lid] = (flashcardCounts[lid] ?? 0) + 1;
        }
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
          if (!lid || !lessonIds.has(lid)) continue;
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
      }

      return NextResponse.json({
        course,
        modules: modules ?? [],
        lessons,
        questionCounts,
        flashcardCounts,
        assetPresence,
      });
    }

    const [{ data: courses }, { data: modules }, { data: lessons }] = await Promise.all([
      admin.from("courses").select("*").order("created_at", { ascending: true }),
      admin.from("modules").select("*").order("sort_order", { ascending: true }),
      admin.from("lessons").select("id, module_id, slug, title_en, title_ar, sort_order, status, video_duration_sec").order("sort_order", { ascending: true }),
    ]);

    return NextResponse.json({
      courses: courses ?? [],
      modules: modules ?? [],
      lessons: lessons ?? [],
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to fetch modules" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const parsed = courseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid module" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { data: course, error } = await admin
      .from("courses")
      .insert(parsed.data)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await admin.from("modules").insert({
      course_id: course.id,
      title_en: "Subject 1",
      title_ar: "المادة 1",
      sort_order: 1,
    });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "create_course",
      entityType: "course",
      entityId: course.id,
      details: { slug: course.slug, status: course.status },
    });

    return NextResponse.json({ course });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create module" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = (await request.json()) as Record<string, any>;

    // v3: a `modules`-table row is a SUBJECT inside a module. Subjects are
    // created / renamed / deleted from the Modules admin page.
    if (body?.action === "create_subject") {
      const admin = createAdminSupabaseClient();
      const courseId = String(body.courseId || "");
      const titleEn = String(body.title_en || "").trim();
      if (!courseId || !titleEn) {
        return NextResponse.json({ error: "Subject needs a module and a title" }, { status: 400 });
      }
      const { data: existing } = await admin
        .from("modules")
        .select("sort_order")
        .eq("course_id", courseId)
        .order("sort_order", { ascending: false })
        .limit(1);
      const sortOrder = ((existing?.[0]?.sort_order as number | undefined) ?? 0) + 1;
      // v3 §12 — a subject can be created fully free / video-only free.
      const subjectAccess = accessLevelSchema.safeParse(body.access_level);
      const { data: subject, error } = await admin
        .from("modules")
        .insert({
          course_id: courseId,
          title_en: titleEn,
          title_ar: String(body.title_ar || "").trim() || null,
          sort_order: sortOrder,
          access_level: subjectAccess.success ? subjectAccess.data : "paid",
        })
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "create_subject",
        entityType: "module",
        entityId: subject.id,
        details: { courseId, title_en: titleEn },
      });
      return NextResponse.json({ subject });
    }

    if (body?.action === "update_subject") {
      const admin = createAdminSupabaseClient();
      const id = String(body.id || "");
      const patch: Record<string, unknown> = {};
      if (typeof body.title_en === "string" && body.title_en.trim()) {
        patch.title_en = body.title_en.trim();
      }
      if (body.title_ar !== undefined) {
        patch.title_ar = String(body.title_ar || "").trim() || null;
      }
      // v3 §12 — renaming a subject can also change its free-access level.
      if (body.access_level !== undefined) {
        const parsedAccess = accessLevelSchema.safeParse(body.access_level);
        if (!parsedAccess.success) {
          return NextResponse.json({ error: "Invalid access_level" }, { status: 400 });
        }
        patch.access_level = parsedAccess.data;
      }
      if (!id || Object.keys(patch).length === 0) {
        return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
      }
      const { data: subject, error } = await admin
        .from("modules")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "update_subject",
        entityType: "module",
        entityId: id,
        details: patch,
      });
      return NextResponse.json({ subject });
    }

    if (body?.action === "delete_subject") {
      const admin = createAdminSupabaseClient();
      const id = String(body.id || "");
      if (!id) return NextResponse.json({ error: "Missing subject id" }, { status: 400 });
      const { error } = await admin.from("modules").delete().eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "delete_subject",
        entityType: "module",
        entityId: id,
      });
      return NextResponse.json({ ok: true });
    }

    // Optional subject reorder action (formerly "reorder_modules" — same
    // rows, v3 name; the old action name is still accepted).
    if (
      (body?.action === "reorder_subjects" || body?.action === "reorder_modules") &&
      Array.isArray(body.moduleIds)
    ) {
      const admin = createAdminSupabaseClient();
      for (let i = 0; i < body.moduleIds.length; i++) {
        await admin.from("modules").update({ sort_order: i + 1 }).eq("id", body.moduleIds[i]);
      }
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "reorder_modules",
        entityType: "course",
        entityId: body.courseId ?? null,
      });
      return NextResponse.json({ ok: true });
    }

    if (body?.action === "reorder_lessons" && Array.isArray(body.lessonIds)) {
      const admin = createAdminSupabaseClient();
      for (let i = 0; i < body.lessonIds.length; i++) {
        await admin.from("lessons").update({ sort_order: i + 1 }).eq("id", body.lessonIds[i]);
      }
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "reorder_lessons",
        entityType: "module",
        entityId: body.moduleId ?? null,
      });
      return NextResponse.json({ ok: true });
    }

    const id = String(body?.id || "");
    if (!id) return NextResponse.json({ error: "Missing module id" }, { status: 400 });

    const partial = courseSchema.partial().safeParse(body);
    if (!partial.success) {
      return NextResponse.json({ error: partial.error.issues[0]?.message || "Invalid update" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { data: updated, error } = await admin
      .from("courses")
      .update(partial.data)
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "update_course",
      entityType: "course",
      entityId: id,
      details: partial.data as Record<string, unknown>,
    });

    return NextResponse.json({ course: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update module" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const admin = createAdminSupabaseClient();
    const { error } = await admin.from("courses").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "delete_course",
      entityType: "course",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete module" }, { status: 500 });
  }
}
