import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Set a new password for the signed-in user (password recovery flow).
 *
 * The recovery session is established server-side by /auth/confirm from
 * the email link, and the server client reads it from the cookies — so
 * this route works with a plain fetch and the page never needs a
 * Supabase browser client. The browser client crashed every page that
 * created one on mount (the header pages, and /reset-password itself),
 * so no client component in this app creates one anymore.
 */
export async function POST(request: Request) {
  const { password } = (await request.json()) as { password?: string };
  if (!password || password.length < 8) {
    return NextResponse.json({ error: "password_too_short" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "no_session" }, { status: 401 });
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
