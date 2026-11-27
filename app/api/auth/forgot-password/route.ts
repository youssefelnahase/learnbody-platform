import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const forgotSchema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    const origin = new URL(request.url).origin;
    const supabase = await createServerSupabaseClient();
    // Point at /auth/confirm (the canonical Supabase email-link target);
    // Supabase appends token_hash + type to this URL.
    await supabase.auth.resetPasswordForEmail(parsed.data.email.toLowerCase().trim(), {
      redirectTo: `${origin}/auth/confirm?next=/reset-password`,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
