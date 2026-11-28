import { exchangeEmailLinkForSessionFromForm } from "@/lib/supabase/email-link";

/**
 * Verify a Supabase email link submitted via POST from the /auth/confirm
 * page and redirect to the requested destination (303 → GET).
 *
 * Verification must happen on POST, not GET: email clients and link
 * checkers prefetch the link (GET), and a GET verification would consume
 * the single-use token before the user's browser runs it, so the user
 * would land on /login with "invalid link" even for a fresh email.
 * Prefetchers only issue GETs, so the token survives until this POST.
 */
export async function POST(request: Request) {
  return exchangeEmailLinkForSessionFromForm(request);
}
