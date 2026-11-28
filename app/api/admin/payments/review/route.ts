import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { splitAmount } from "@/lib/manual-payments";
import type { ManualPayment } from "@/lib/types";

const reviewSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["approve", "reject"]),
  adminNote: z.string().max(500).optional(),
});

/**
 * Approve or reject a manual payment request.
 * Approve: creates one `purchases` row per course (status 'paid') — that
 * is what unlocks the course in My Library — and bumps the coupon's
 * usage count when one was used. Reject: creates nothing.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review request." }, { status: 400 });
    }
    const { id, action, adminNote } = parsed.data;

    const admin = createAdminSupabaseClient();
    const { data: paymentRow, error: loadError } = await admin
      .from("manual_payments")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (loadError || !paymentRow) {
      return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    }
    const payment = paymentRow as ManualPayment;
    if (payment.status !== "pending") {
      return NextResponse.json(
        { error: "This payment has already been reviewed." },
        { status: 400 }
      );
    }

    const note = (adminNote ?? "").trim() || null;
    const reviewedAt = new Date().toISOString();

    if (action === "approve") {
      const courseIds = payment.course_ids ?? [];
      // Only grant courses that still exist.
      const { data: existing } = await admin
        .from("courses")
        .select("id")
        .in("id", courseIds);
      const existingIds = ((existing ?? []) as Array<{ id: string }>).map((c) => c.id);
      if (existingIds.length === 0) {
        return NextResponse.json(
          { error: "None of the courses in this payment still exist." },
          { status: 400 }
        );
      }

      const shares = splitAmount(payment.total_egp, existingIds.length);
      const purchases = existingIds.map((courseId, i) => ({
        user_id: payment.user_id,
        course_id: courseId,
        lesson_id: null,
        price_paid_egp: shares[i],
        currency: "EGP",
        discount_code: payment.discount_code,
        payment_provider: payment.payment_method,
        payment_ref: payment.id,
        status: "paid",
        granted_by: actor.id,
      }));
      const { error: insertError } = await admin.from("purchases").insert(purchases);
      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      // Bump the coupon usage count (best effort — the approval itself
      // already succeeded, so never fail the review over this).
      if (payment.discount_code) {
        const { data: discount } = await admin
          .from("discounts")
          .select("id, uses")
          .eq("code", payment.discount_code)
          .maybeSingle();
        if (discount) {
          await admin
            .from("discounts")
            .update({ uses: (discount.uses ?? 0) + 1 })
            .eq("id", discount.id);
        }
      }
    }

    const { error: updateError } = await admin
      .from("manual_payments")
      .update({
        status: action === "approve" ? "approved" : "rejected",
        reviewed_by: actor.id,
        reviewed_at: reviewedAt,
        admin_note: note,
        updated_at: reviewedAt,
      })
      .eq("id", id);
    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: action === "approve" ? "approve_manual_payment" : "reject_manual_payment",
      entityType: "manual_payment",
      entityId: id,
      details: { total_egp: payment.total_egp, course_ids: payment.course_ids },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to review the payment." }, { status: 500 });
  }
}
