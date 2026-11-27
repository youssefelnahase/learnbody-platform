import { NextResponse } from "next/server";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { deleteR2Object, listR2Objects, putR2Object } from "@/lib/r2";

export async function GET() {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();
    const [{ data: dbMedia }, r2Objects] = await Promise.all([
      admin.from("media_library").select("*").order("created_at", { ascending: false }),
      listR2Objects().catch(() => []),
    ]);

    return NextResponse.json({
      media: dbMedia ?? [],
      r2Objects,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load media" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const formData = await request.formData();
    const file = formData.get("file");
    const fileType = String(formData.get("fileType") || "video");
    const lessonSlug = String(formData.get("lessonSlug") || "general")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-");
    const lessonId = formData.get("lessonId") ? String(formData.get("lessonId")) : null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const r2Key = `lessons/${lessonSlug}/${Date.now()}-${cleanName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const contentType = file.type || "application/octet-stream";

    await putR2Object(r2Key, bytes, contentType);

    const admin = createAdminSupabaseClient();
    const validType = ["video", "audio", "subtitle", "pdf", "image"].includes(fileType)
      ? fileType
      : "video";

    const { data: record, error } = await admin
      .from("media_library")
      .insert({
        title: file.name,
        r2_key: r2Key,
        file_type: validType,
        mime_type: contentType,
        size_bytes: bytes.byteLength,
        lesson_id: lessonId,
        uploaded_by: actor.id,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "upload_media",
      entityType: "media",
      entityId: record.id,
      details: { r2Key, fileType: validType, sizeBytes: bytes.byteLength },
    });

    return NextResponse.json({ media: record });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const r2Key = searchParams.get("r2Key");

    const admin = createAdminSupabaseClient();
    if (r2Key) {
      await deleteR2Object(r2Key);
    }
    if (id) {
      await admin.from("media_library").delete().eq("id", id);
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "delete_media",
      entityType: "media",
      entityId: id ?? r2Key,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete media" }, { status: 500 });
  }
}
