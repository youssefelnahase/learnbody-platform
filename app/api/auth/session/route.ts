import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-guards";

/**
 * Current signed-in user (with admin role), for client components.
 *
 * The header is rendered from a server prop in the root layout, but soft
 * navigation does not re-run the layout — so after login/logout the header
 * would keep showing the stale state until a manual refresh. The header
 * re-checks this endpoint whenever the client-side auth state changes and
 * updates itself immediately, with no refresh.
 */
export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}
