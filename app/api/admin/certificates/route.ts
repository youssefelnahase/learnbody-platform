import { NextResponse } from "next/server";
import { requireAdmin, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Certificate } from "@/lib/types";

/**
 * GET /api/admin/certificates — read-only list of issued certificates
 * (student, module, issue date) for Admin → Certificates. Issuing is
 * automatic on passing the final exam; there is no manual issuing.
 */
export async function GET() {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();

    const { data: certs, error } = await admin
      .from("certificates")
      .select("*")
      .order("issued_at", { ascending: false });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (certs ?? []) as Certificate[];
    if (rows.length === 0) return NextResponse.json({ certificates: [] });

    const userIds = [...new Set(rows.map((c) => c.user_id))];
    const moduleIds = [...new Set(rows.map((c) => c.module_id))];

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
      certificates: rows.map((c) => {
        const profile = profileMap.get(c.user_id);
        const course = courseMap.get(c.module_id);
        return {
          ...c,
          studentName: profile?.name ?? c.student_name,
          studentEmail: profile?.email ?? "",
          moduleTitle: course?.title_en ?? c.module_id,
          moduleSlug: course?.slug ?? "",
        };
      }),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load certificates" }, { status: 500 });
  }
}
