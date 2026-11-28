import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { computeOrder } from "@/lib/manual-payments";

const couponSchema = z.object({
  code: z.string().trim().min(1).max(40),
  courseIds: z.array(z.string().min(1)).min(1).max(20),
});

/** Validate a coupon code against the order and return the discounted total. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = couponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ valid: false, error: "Invalid coupon request." }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    try {
      const order = await computeOrder(admin, parsed.data.courseIds, parsed.data.code);
      return NextResponse.json({
        valid: true,
        pctOff: order.pctOff,
        discountEgp: order.discountEgp,
        totalEgp: order.totalEgp,
      });
    } catch (err) {
      return NextResponse.json(
        { valid: false, error: err instanceof Error ? err.message : "This coupon is not valid." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json({ valid: false, error: "Invalid coupon request." }, { status: 400 });
  }
}
