import { NextResponse } from "next/server";
import { requireAdmin, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { signR2GetUrl } from "@/lib/r2";
import type { ManualPayment } from "@/lib/types";

/**
 * List manual payment requests (newest first) for the admin review
 * section, enriched with the buyer, the course titles and a short-lived
 * signed URL for the receipt image (receipts live in the private R2
 * bucket and must never be public).
 */
export async function GET() {
  try {
    await requireAdmin();
    const admin = createAdminSupabaseClient();

    const { data: payments, error } = await admin
      .from("manual_payments")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (payments ?? []) as ManualPayment[];
    if (rows.length === 0) return NextResponse.json({ payments: [] });

    const userIds = [...new Set(rows.map((p) => p.user_id))];
    const courseIds = [...new Set(rows.flatMap((p) => p.course_ids ?? []))];

    const [{ data: profiles }, { data: courses }] = await Promise.all([
      admin.from("profiles").select("id, name, email").in("id", userIds),
      courseIds.length > 0
        ? admin.from("courses").select("id, title_en").in("id", courseIds)
        : Promise.resolve({ data: [] as Array<{ id: string; title_en: string }> }),
    ]);

    const profileMap = new Map(
      ((profiles ?? []) as Array<{ id: string; name: string | null; email: string }>).map(
        (p) => [p.id, p]
      )
    );
    const courseMap = new Map(
      ((courses ?? []) as Array<{ id: string; title_en: string }>).map((c) => [c.id, c.title_en])
    );

    const enriched = await Promise.all(
      rows.map(async (p) => {
        let receiptUrl: string | null = null;
        try {
          receiptUrl = await signR2GetUrl(p.receipt_r2_key, 900);
        } catch {
          receiptUrl = null;
        }
        const profile = profileMap.get(p.user_id);
        return {
          ...p,
          userName: profile?.name ?? "",
          userEmail: profile?.email ?? "",
          courses: (p.course_ids ?? []).map((id) => ({
            id,
            title: courseMap.get(id) ?? id,
          })),
          receiptUrl,
        };
      })
    );

    return NextResponse.json({ payments: enriched });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load payments" }, { status: 500 });
  }
}
