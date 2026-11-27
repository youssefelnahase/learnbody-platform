import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth-guards";

const waitlistSchema = z.object({
  email: z.string().email(),
  productOrCourse: z.string().trim().min(1).max(160),
  courseId: z.string().uuid().nullable().optional(),
  locale: z.enum(["en", "ar"]).default("en"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = waitlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
    }

    const user = await getCurrentUser();
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase.from("waitlist").insert({
      email: parsed.data.email.toLowerCase().trim(),
      product_or_course: parsed.data.productOrCourse,
      course_id: parsed.data.courseId ?? null,
      user_id: user?.id ?? null,
      locale: parsed.data.locale,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to join waitlist" },
      { status: 500 }
    );
  }
}
