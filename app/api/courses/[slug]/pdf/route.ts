import { NextResponse } from "next/server";
import { getCurrentUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getR2ObjectBytes } from "@/lib/r2";
import { watermarkPdfBytes } from "@/lib/pdf-watermark";
import { resolveLessonAccess } from "@/lib/access";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    // v3 §12 — anonymous visitors may download the PDF of a FULLY FREE
    // lesson (no login, no purchase); every other lesson still needs a
    // signed-in owner. getCurrentUser (not requireUser) is what makes
    // that possible — the purchase check below still gates paid lessons.
    const user = await getCurrentUser();
    const { slug } = await context.params;
    const { searchParams } = new URL(request.url);
    const locale = searchParams.get("locale") === "ar" ? "ar" : "en";
    const lessonIdParam = searchParams.get("lessonId");

    const admin = createAdminSupabaseClient();

    // Resolve course by slug
    const { data: course } = await admin
      .from("courses")
      .select("id, slug, status, access_level")
      .eq("slug", slug)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    const isAdmin = Boolean(user?.role);
    if (course.status !== "published" && !isAdmin) {
      return NextResponse.json({ error: "Course not published" }, { status: 403 });
    }

    // Resolve lesson
    const { data: modules } = await admin
      .from("modules")
      .select("id")
      .eq("course_id", course.id)
      .order("sort_order", { ascending: true });

    const moduleIds = (modules ?? []).map((m) => m.id);
    if (moduleIds.length === 0) {
      return NextResponse.json({ error: "No modules found" }, { status: 404 });
    }

    const { data: lessons } = await admin
      .from("lessons")
      .select("id, slug, module_id, access_level, is_video_free")
      .in("module_id", moduleIds)
      .order("sort_order", { ascending: true });

    const targetLesson =
      (lessonIdParam ? (lessons ?? []).find((l) => l.id === lessonIdParam) : (lessons ?? [])[0]) ??
      null;

    if (!targetLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // Enforce purchase check unless admin — v3 §12: a fully-free lesson
    // (itself, its subject or its module) is open to everyone, including
    // anonymous visitors. A video-only-free lesson still needs a purchase
    // for the PDF (only its video is free).
    const { data: subjectRow } = await admin
      .from("modules")
      .select("id, access_level")
      .eq("id", targetLesson.module_id)
      .maybeSingle();
    let hasPurchase = isAdmin;
    if (user && !isAdmin) {
      const { data: purchases } = await admin
        .from("purchases")
        .select("id")
        .eq("user_id", user.id)
        .in("status", ["paid", "manual_grant"])
        .or(`course_id.eq.${course.id},lesson_id.eq.${targetLesson.id}`);
      hasPurchase = Boolean(purchases && purchases.length > 0);
    }
    const lessonAccess = resolveLessonAccess(
      targetLesson as { access_level?: string; is_video_free?: boolean },
      subjectRow as { access_level?: string } | null,
      course as { access_level?: string },
      hasPurchase
    );
    if (!lessonAccess.paidAssetsFree) {
      return NextResponse.json(
        { error: user ? "Purchase required to download PDF" : "Log in to download this PDF" },
        { status: user ? 403 : 401 }
      );
    }

    const { data: asset } = await admin
      .from("lesson_assets")
      .select("r2_pdf_en_key, r2_pdf_ar_key")
      .eq("lesson_id", targetLesson.id)
      .maybeSingle();

    const pdfKey =
      locale === "ar"
        ? asset?.r2_pdf_ar_key || asset?.r2_pdf_en_key
        : asset?.r2_pdf_en_key || asset?.r2_pdf_ar_key;

    if (!pdfKey) {
      return NextResponse.json(
        { error: "PDF summary has not been uploaded for this lesson yet" },
        { status: 404 }
      );
    }

    const rawBytes = await getR2ObjectBytes(pdfKey);
    const stampedBytes = await watermarkPdfBytes(rawBytes, {
      // Anonymous free-lesson downloads are stamped as a guest, not as
      // a named buyer (there is no buyer to name).
      buyerName: user?.name ?? "LearnBody Guest",
      buyerEmail: user?.email ?? "guest@learn.elnahas.pp.ua",
      downloadedAt: new Date(),
    });

    const filename = `learnbody-${course.slug}-summary-${locale}.pdf`;
    return new NextResponse(new Uint8Array(stampedBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, private",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare PDF" },
      { status: 500 }
    );
  }
}
