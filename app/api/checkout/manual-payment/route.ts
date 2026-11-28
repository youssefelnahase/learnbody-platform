import { NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { putR2Object } from "@/lib/r2";
import { computeOrder } from "@/lib/manual-payments";
import type { PaymentMethod } from "@/lib/types";

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

function parseCourseIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === "string");
  } catch {
    // Fall back to a comma-separated list.
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Submit a manual (local) payment: the buyer paid with Vodafone Cash or
 * InstaPay and uploads a photo of the receipt. The receipt goes to the
 * private R2 bucket and one manual_payments row (status 'pending') is
 * created. Access is NOT granted here — only when the owner approves the
 * payment in /admin/payments (which then creates the `purchases` rows).
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const formData = await request.formData();

    const courseIds = parseCourseIds(
      typeof formData.get("courseIds") === "string"
        ? (formData.get("courseIds") as string)
        : null
    );
    const couponCode = String(formData.get("couponCode") ?? "").trim();
    const paymentMethod = String(formData.get("paymentMethod") ?? "") as PaymentMethod;
    const senderName = String(formData.get("senderName") ?? "").trim().slice(0, 120);
    const senderPhone = String(formData.get("senderPhone") ?? "").trim().slice(0, 40);
    const receipt = formData.get("receipt");

    if (courseIds.length === 0) {
      return NextResponse.json({ error: "Choose at least one course to buy." }, { status: 400 });
    }
    if (paymentMethod !== "vodafone_cash" && paymentMethod !== "instapay") {
      return NextResponse.json({ error: "Choose a payment method." }, { status: 400 });
    }
    if (!(receipt instanceof File)) {
      return NextResponse.json({ error: "Please upload a photo of your payment receipt." }, { status: 400 });
    }
    if (!receipt.type.startsWith("image/")) {
      return NextResponse.json({ error: "The receipt must be an image file." }, { status: 400 });
    }
    if (receipt.size > MAX_RECEIPT_BYTES) {
      return NextResponse.json(
        { error: "The receipt image must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();

    // Re-validate everything server-side (never trust client totals).
    let order;
    try {
      order = await computeOrder(admin, courseIds, couponCode || null);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "This order is not valid." },
        { status: 400 }
      );
    }

    // Upload the receipt to the private R2 bucket first (the DB row
    // requires a receipt key, so a failed upload must fail the submit).
    const cleanName = receipt.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "receipt";
    const receiptKey = `receipts/${user.id}/${Date.now()}-${cleanName}`;
    const bytes = new Uint8Array(await receipt.arrayBuffer());
    await putR2Object(receiptKey, bytes, receipt.type || "image/jpeg");

    const { data, error } = await admin
      .from("manual_payments")
      .insert({
        user_id: user.id,
        course_ids: order.courses.map((c) => c.id),
        total_egp: order.totalEgp,
        discount_code: order.discountCode,
        discount_egp: order.discountEgp,
        payment_method: paymentMethod,
        sender_name: senderName || null,
        sender_phone: senderPhone || null,
        receipt_r2_key: receiptKey,
        receipt_mime: receipt.type || null,
        status: "pending",
      })
      .select("id")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Could not save the payment. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, id: data.id });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not submit the payment." },
      { status: 500 }
    );
  }
}
