import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const reviewSchema = z.object({
  courseId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  reviewText: z.string().trim().min(5).max(800),
  reviewerSubtitle: z.string().trim().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please provide a valid rating and review" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { error } = await admin.from("course_reviews").upsert(
      {
        user_id: user.id,
        course_id: parsed.data.courseId,
        reviewer_name: user.name || "Medical Student",
        reviewer_subtitle: parsed.data.reviewerSubtitle || null,
        rating: parsed.data.rating,
        review_text: parsed.data.reviewText,
        is_approved: false,
      },
      { onConflict: "user_id,course_id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to submit review" }, { status: 500 });
  }
}
