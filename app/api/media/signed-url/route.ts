import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { signR2GetUrl } from "@/lib/r2";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const lessonId = searchParams.get("lessonId");
    const kind = searchParams.get("kind") || "video";

    if (!lessonId) {
      return NextResponse.json({ error: "Missing lessonId" }, { status: 400 });
    }

    const user = await getCurrentUser();
    const isAdmin = Boolean(user?.role);

    const admin = createAdminSupabaseClient();
    const { data: lesson } = await admin
      .from("lessons")
      .select("id, module_id, status, is_video_free, r2_video_key, r2_audio_dub_ar_key, r2_subtitles_en_key, r2_subtitles_ar_key")
      .eq("id", lessonId)
      .maybeSingle();

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    if (lesson.status !== "published" && !isAdmin) {
      return NextResponse.json({ error: "Lesson is not published" }, { status: 403 });
    }

    // Check access for paid-only audio dub if lesson.is_video_free is false (videos are always free in V1)
    let key: string | null = null;
    if (kind === "video") key = lesson.r2_video_key;
    else if (kind === "audio_ar") key = lesson.r2_audio_dub_ar_key;
    else if (kind === "subtitles_en") key = lesson.r2_subtitles_en_key;
    else if (kind === "subtitles_ar") key = lesson.r2_subtitles_ar_key;

    if (!key) {
      return NextResponse.json({ error: "Requested media track is not available" }, { status: 404 });
    }

    const url = await signR2GetUrl(key, 900);
    return NextResponse.json({ url, expiresIn: 900 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sign media URL" },
      { status: 500 }
    );
  }
}
