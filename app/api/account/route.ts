import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const accountSchema = z.object({
  name: z.string().trim().min(2).max(100),
  preferredLocale: z.enum(["en", "ar"]),
});

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = accountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid profile data" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { error } = await admin
      .from("profiles")
      .update({
        name: parsed.data.name,
        preferred_locale: parsed.data.preferredLocale,
      })
      .eq("id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update account" }, { status: 500 });
  }
}
