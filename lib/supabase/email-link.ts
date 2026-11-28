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

export interface EmailLinkParams {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  rawNext: string;
}

/**
 * Verify a Supabase email link (PKCE `code` or `token_hash` + `type`) and
 * return the absolute URL to redirect to on success, or null when the link
 * has no usable token or Supabase rejects it.
 *
 * Recovery links land on /reset-password by default; every other link
 * lands on /my-library unless an explicit (same-site) `next` is given.
 */
export async function resolveEmailLinkDestination(
  params: EmailLinkParams,
  origin: string
): Promise<string | null> {
  const { code, tokenHash, type, rawNext } = params;
  const next = rawNext.startsWith("/")
    ? rawNext
    : type === "recovery"
      ? "/reset-password"
      : "/my-library";

  const supabase = await createServerSupabaseClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return `${origin}${next}`;
    }
    return null;
  }

  if (tokenHash && type && (VALID_OTP_TYPES as string[]).includes(type)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    if (!error) {
      return `${origin}${next}`;
    }
  }

  return null;
}

/**
 * Exchange a Supabase email link for a session and redirect to the
 * requested page.
 *
 * Supabase sends email links (signup confirmation, password recovery, ...)
 * with either a PKCE `code` or a `token_hash` + `type` pair, appended to the
 * redirect URL. /auth/callback (OAuth and legacy flows) routes through this
 * helper so neither link style can strand the user on the login page.
 *
 * NOTE: /auth/confirm (the default Supabase email-link target) does NOT
 * verify on GET. Email clients and link checkers prefetch links, and a GET
 * verification would consume the single-use token before the user's browser
 * ever runs it — the user then lands on /login with "invalid link" even for
 * a fresh email. /auth/confirm instead renders a page whose form POSTs the
 * token to /api/auth/confirm (see exchangeEmailLinkForSessionFromForm);
 * prefetchers only issue GETs, so the token survives until the user acts.
 */
export async function exchangeEmailLinkForSession(request: Request): Promise<NextResponse> {
  const { searchParams, origin } = new URL(request.url);
  const destination = await resolveEmailLinkDestination(
    {
      code: searchParams.get("code"),
      tokenHash: searchParams.get("token_hash"),
      type: searchParams.get("type"),
      rawNext: searchParams.get("next") || "",
    },
    origin
  );

  if (destination) {
    return NextResponse.redirect(destination);
  }
  return NextResponse.redirect(`${origin}/login?error=auth_link_invalid`);
}

/**
 * Verify an email link submitted via POST (from the /auth/confirm page's
 * form) and redirect to the requested page. A 303 is used so the browser
 * follows the redirect with a GET. On failure the user lands on /login
 * with the invalid-link error, exactly like the GET helper.
 */
export async function exchangeEmailLinkForSessionFromForm(
  request: Request
): Promise<NextResponse> {
  const { origin } = new URL(request.url);
  const formData = await request.formData();
  const destination = await resolveEmailLinkDestination(
    {
      code: formValue(formData.get("code")),
      tokenHash: formValue(formData.get("token_hash")),
      type: formValue(formData.get("type")),
      rawNext: formValue(formData.get("next")) || "",
    },
    origin
  );

  if (destination) {
    return NextResponse.redirect(destination, 303);
  }
  return NextResponse.redirect(`${origin}/login?error=auth_link_invalid`, 303);
}

function formValue(value: FormDataEntryValue | null): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
