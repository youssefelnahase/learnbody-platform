import { exchangeEmailLinkForSession } from "@/lib/supabase/email-link";

/**
 * OAuth / PKCE callback and forgot-password redirect target.
 *
 * Handles both link styles Supabase can send: a PKCE `code` (exchanged for
 * a session) and a `token_hash` + `type` pair (verified via OTP). Recovery
 * links land on /reset-password; everything else lands on `next` or
 * /my-library. See lib/supabase/email-link.ts.
 */
export async function GET(request: Request) {
  return exchangeEmailLinkForSession(request);
}
