import type { SupabaseClient } from "@supabase/supabase-js";
import type { Course, Discount } from "@/lib/types";

/**
 * Shared manual-payment helpers, used by both the public checkout API
 * routes (coupon validation, order submit) and the admin review route.
 * All money is computed server-side from the courses table — client
 * totals are never trusted. v3: a "course" row IS a module, so the
 * bought item is a module and approving unlocks the whole module.
 */

export interface CouponCheck {
  valid: boolean;
  discount: Discount | null;
  error?: string;
}

/** Look a coupon code up in the discounts table and check it is usable. */
export async function validateCouponCode(
  admin: SupabaseClient,
  rawCode: string
): Promise<CouponCheck> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { valid: false, discount: null, error: "Coupon code is empty." };

  const { data } = await admin
    .from("discounts")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  const discount = (data as Discount | null) ?? null;

  if (!discount) return { valid: false, discount: null, error: "This coupon does not exist." };
  if (!discount.is_active)
    return { valid: false, discount: null, error: "This coupon is no longer active." };

  const now = Date.now();
  if (discount.valid_from && new Date(discount.valid_from).getTime() > now)
    return { valid: false, discount: null, error: "This coupon is not valid yet." };
  if (discount.valid_to && new Date(discount.valid_to).getTime() < now)
    return { valid: false, discount: null, error: "This coupon has expired." };
  if (
    discount.max_uses !== null &&
    discount.max_uses !== undefined &&
    discount.uses >= discount.max_uses
  )
    return { valid: false, discount: null, error: "This coupon has been used up." };

  return { valid: true, discount };
}

export interface OrderComputation {
  courses: Course[];
  subtotalEgp: number;
  discountCode: string | null;
  pctOff: number;
  discountEgp: number;
  totalEgp: number;
}

/**
 * Load the requested modules (published only) and compute the order
 * amounts. Throws an Error with a user-facing message when a module is
 * unknown, not published, or the coupon is invalid.
 */
export async function computeOrder(
  admin: SupabaseClient,
  courseIds: string[],
  rawCouponCode?: string | null
): Promise<OrderComputation> {
  const uniqueIds = [...new Set(courseIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    throw new Error("Choose at least one module to buy.");
  }

  const { data } = await admin
    .from("courses")
    .select("*")
    .in("id", uniqueIds)
    .eq("status", "published");
  const courses = (data ?? []) as Course[];

  if (courses.length !== uniqueIds.length) {
    throw new Error("One of the selected modules is not available for purchase.");
  }

  const subtotalEgp = courses.reduce((sum, c) => sum + (c.price_egp || 0), 0);

  let discountCode: string | null = null;
  let pctOff = 0;
  let discountEgp = 0;

  const couponCode = (rawCouponCode ?? "").trim();
  if (couponCode) {
    const check = await validateCouponCode(admin, couponCode);
    if (!check.valid || !check.discount) {
      throw new Error(check.error ?? "This coupon is not valid.");
    }
    discountCode = check.discount.code;
    pctOff = check.discount.pct_off;
    discountEgp = Math.round((subtotalEgp * pctOff) / 100);
  }

  return {
    courses,
    subtotalEgp,
    discountCode,
    pctOff,
    discountEgp,
    totalEgp: Math.max(0, subtotalEgp - discountEgp),
  };
}

/**
 * Split a total amount across N courses so the per-course shares add up
 * exactly to the total (any remainder from rounding goes to the first).
 */
export function splitAmount(totalEgp: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(totalEgp / count);
  const remainder = totalEgp - base * count;
  return Array.from({ length: count }, (_, i) => base + (i === 0 ? remainder : 0));
}
