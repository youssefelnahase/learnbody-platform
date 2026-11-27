import { NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getR2ObjectBytes } from "@/lib/r2";
import { watermarkPdfBytes } from "@/lib/pdf-watermark";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await requireUser();
    const { slug } = await context.params;
    const { searchParams } = new URL(request.url);
    const locale = searchParams.get("locale") === "ar" ? "ar" : "en";
    const lessonIdParam = searchParams.get("lessonId");

    const admin = createAdminSupabaseClient();

    // Resolve course by slug
    const { data: course } = await admin
      .from("courses")
      .select("id, slug, status")
      .eq("slug", slug)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    const isAdmin = Boolean(user.role);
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
      .select("id, slug")
      .in("module_id", moduleIds)
      .order("sort_order", { ascending: true });

    const targetLesson =
      (lessonIdParam ? (lessons ?? []).find((l) => l.id === lessonIdParam) : (lessons ?? [])[0]) ??
      null;

    if (!targetLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // Enforce purchase check unless admin
    if (!isAdmin) {
      const { data: purchases } = await admin
        .from("purchases")
        .select("id")
        .eq("user_id", user.id)
        .in("status", ["paid", "manual_grant"])
        .or(`course_id.eq.${course.id},lesson_id.eq.${targetLesson.id}`);

      if (!purchases || purchases.length === 0) {
        return NextResponse.json({ error: "Purchase required to download PDF" }, { status: 403 });
      }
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
      buyerName: user.name,
      buyerEmail: user.email,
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
