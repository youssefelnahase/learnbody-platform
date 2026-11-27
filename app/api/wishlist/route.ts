import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const wishlistSchema = z.object({
  courseId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = wishlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid course ID" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { data: existing } = await admin
      .from("wishlists")
      .select("id")
      .eq("user_id", user.id)
      .eq("course_id", parsed.data.courseId)
      .maybeSingle();

    if (existing) {
      await admin.from("wishlists").delete().eq("id", existing.id);
      return NextResponse.json({ saved: false });
    }

    await admin.from("wishlists").insert({
      user_id: user.id,
      course_id: parsed.data.courseId,
    });

    return NextResponse.json({ saved: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to toggle wishlist" }, { status: 500 });
  }
}
