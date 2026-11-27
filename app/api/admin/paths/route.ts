import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const pathSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  title_en: z.string().trim().min(2).max(160),
  title_ar: z.string().trim().max(160).nullable().optional(),
  description_en: z.string().trim().max(2000).default(""),
  description_ar: z.string().trim().max(2000).nullable().optional(),
  category: z.enum(["physiology", "anatomy", "internal", "cardiology", "pharma"]).nullable().optional(),
  course_ids: z.array(z.string().uuid()).default([]),
  total_hours: z.number().min(0.5).max(500).default(1),
  status: z.enum(["draft", "coming_soon", "published"]).default("coming_soon"),
  sort_order: z.number().int().min(1).default(1),
});

export async function GET() {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();
    const [{ data: paths }, { data: courses }] = await Promise.all([
      admin.from("learning_paths").select("*").order("sort_order", { ascending: true }),
      admin.from("courses").select("id, slug, title_en, category, status").order("created_at", { ascending: true }),
    ]);

    return NextResponse.json({
      paths: paths ?? [],
      courses: courses ?? [],
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to fetch learning paths" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const parsed = pathSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid learning path" },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { id: _ignored, ...payload } = parsed.data;
    const { data: created, error } = await admin
      .from("learning_paths")
      .insert(payload)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "create_learning_path",
      entityType: "learning_path",
      entityId: created.id,
      details: { slug: created.slug, status: created.status },
    });

    return NextResponse.json({ path: created });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create learning path" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = (await request.json()) as Record<string, unknown>;
    const id = String(body?.id || "");
    if (!id) return NextResponse.json({ error: "Missing path id" }, { status: 400 });

    const partial = pathSchema.partial().safeParse(body);
    if (!partial.success) {
      return NextResponse.json(
        { error: partial.error.issues[0]?.message || "Invalid update" },
        { status: 400 }
      );
    }

    const { id: _omit, ...updates } = partial.data;
    const admin = createAdminSupabaseClient();
    const { data: updated, error } = await admin
      .from("learning_paths")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "update_learning_path",
      entityType: "learning_path",
      entityId: id,
      details: updates as Record<string, unknown>,
    });

    return NextResponse.json({ path: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update learning path" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const admin = createAdminSupabaseClient();
    const { error } = await admin.from("learning_paths").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "delete_learning_path",
      entityType: "learning_path",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete learning path" }, { status: 500 });
  }
}
