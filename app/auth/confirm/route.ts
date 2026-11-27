import { exchangeEmailLinkForSession } from "@/lib/supabase/email-link";

/**
 * Default Supabase email-link target.
 *
 * Supabase builds its email links (signup confirmation, password recovery,
 * email change, ...) on top of this route when no explicit redirect URL is
 * configured, e.g.:
 *   /auth/confirm?token_hash=...&type=recovery&next=/reset-password
 *
 * The shared helper verifies the token (or exchanges a PKCE code) and
 * redirects to `next` with a valid session — recovery links land on
 * /reset-password so the user can choose a new password.
 */
export async function GET(request: Request) {
  return exchangeEmailLinkForSession(request);
}
