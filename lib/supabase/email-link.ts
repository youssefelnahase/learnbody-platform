import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const VALID_OTP_TYPES: EmailOtpType[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

/**
 * Exchange a Supabase email link for a session and redirect to the
 * requested page.
 *
 * Supabase sends email links (signup confirmation, password recovery, ...)
 * with either a PKCE `code` or a `token_hash` + `type` pair, appended to the
 * redirect URL. Both /auth/confirm (the default Supabase email-link target)
 * and /auth/callback (used by the forgot-password flow and OAuth) route
 * through this helper so neither link style can strand the user on the
 * login page.
 *
 * Recovery links land on /reset-password by default; every other link
 * lands on /my-library unless an explicit (same-site) `next` is given.
 */
export async function exchangeEmailLinkForSession(request: Request): Promise<NextResponse> {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const rawNext = searchParams.get("next") || "";
  const next = rawNext.startsWith("/")
    ? rawNext
    : type === "recovery"
      ? "/reset-password"
      : "/my-library";

  const supabase = await createServerSupabaseClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  } else if (tokenHash && type && (VALID_OTP_TYPES as string[]).includes(type)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_link_invalid`);
}
