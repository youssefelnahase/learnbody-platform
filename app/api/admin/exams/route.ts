import { NextResponse } from "next/server";
import { requireAdmin, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { ExamAttempt } from "@/lib/types";

/**
 * GET /api/admin/exams — per-module final-exam attempts list for
 * Admin → Final exams (student, module, score, passed, date).
 * Optional ?moduleId=<courses.id> filters to one module.
 */
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();
    const { searchParams } = new URL(request.url);
    const moduleId = searchParams.get("moduleId");

    let q = admin.from("exam_attempts").select("*").order("created_at", { ascending: false });
    if (moduleId) {
      q = q.eq("module_id", moduleId);
    }
    const { data: attempts, error } = await q;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (attempts ?? []) as ExamAttempt[];
    if (rows.length === 0) return NextResponse.json({ attempts: [] });

    const userIds = [...new Set(rows.map((a) => a.user_id))];
    const moduleIds = [...new Set(rows.map((a) => a.module_id))];

    const [{ data: profiles }, { data: courses }] = await Promise.all([
      admin.from("profiles").select("id, name, email").in("id", userIds),
      admin.from("courses").select("id, slug, title_en").in("id", moduleIds),
    ]);

    const profileMap = new Map(
      ((profiles ?? []) as Array<{ id: string; name: string | null; email: string }>).map(
        (p) => [p.id, p]
      )
    );
    const courseMap = new Map(
      ((courses ?? []) as Array<{ id: string; slug: string; title_en: string }>).map((c) => [
        c.id,
        c,
      ])
    );

    return NextResponse.json({
      attempts: rows.map((a) => {
        const profile = profileMap.get(a.user_id);
        const course = courseMap.get(a.module_id);
        return {
          ...a,
          studentName: profile?.name ?? "",
          studentEmail: profile?.email ?? "",
          moduleTitle: course?.title_en ?? a.module_id,
          moduleSlug: course?.slug ?? "",
        };
      }),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load exam attempts" }, { status: 500 });
  }
}
