import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const courseSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  title_en: z.string().trim().min(2).max(160),
  title_ar: z.string().trim().max(160).nullable().optional(),
  description_en: z.string().trim().max(2000).default(""),
  description_ar: z.string().trim().max(2000).nullable().optional(),
  category: z.enum(["physiology", "anatomy", "internal", "cardiology", "pharma"]),
  level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  price_egp: z.number().int().min(0).default(75),
  old_price_egp: z.number().int().min(0).nullable().optional(),
  badge: z.enum(["bestseller", "new", "coming_soon"]).nullable().optional(),
  status: z.enum(["draft", "in_review", "coming_soon", "published"]).default("draft"),
  learning_outcomes_en: z.array(z.string()).default([]),
  learning_outcomes_ar: z.array(z.string()).default([]),
});

export async function GET() {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();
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
    return NextResponse.json({ error: "Failed to fetch courses" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const parsed = courseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid course" }, { status: 400 });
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
      title_en: "Module 1 — Core Lesson",
      title_ar: "الوحدة 1 — الدرس الأساسي",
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
    return NextResponse.json({ error: "Failed to create course" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = (await request.json()) as Record<string, any>;

    // Optional module reorder action
    if (body?.action === "reorder_modules" && Array.isArray(body.moduleIds)) {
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
    if (!id) return NextResponse.json({ error: "Missing course id" }, { status: 400 });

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
    return NextResponse.json({ error: "Failed to update course" }, { status: 500 });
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
    return NextResponse.json({ error: "Failed to delete course" }, { status: 500 });
  }
}
