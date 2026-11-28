import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const settingsUpdateSchema = z.object({
  default_price_egp: z.number().int().min(0).optional(),
  payments_enabled: z.boolean().optional(),
  blog_url: z.string().url().optional(),
  vodafone_cash_number: z.string().trim().min(1).max(40).optional(),
  instapay_number: z.string().trim().min(1).max(40).optional(),
});

export async function GET() {
  try {
    await requireOwner();
    const admin = createAdminSupabaseClient();
    const [{ data: settingsRows }, { data: admins }, { data: profiles }, { data: reviews }, { data: logs }] =
      await Promise.all([
        admin.from("site_settings").select("*"),
        admin.from("admins").select("*").order("granted_at", { ascending: true }),
        admin.from("profiles").select("id, name, email"),
        admin.from("course_reviews").select("*").order("created_at", { ascending: false }),
        admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(30),
      ]);

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const enrichedAdmins = (admins ?? []).map((a) => ({
      ...a,
      email: profileMap.get(a.user_id)?.email ?? "Unknown",
      name: profileMap.get(a.user_id)?.name ?? "",
    }));

    return NextResponse.json({
      settings: settingsRows ?? [],
      admins: enrichedAdmins,
      reviews: reviews ?? [],
      auditLogs: logs ?? [],
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireOwner();
    const body = (await request.json()) as Record<string, any>;
    const admin = createAdminSupabaseClient();

    if (body.action === "add_editor") {
      const email = String(body.email || "").toLowerCase().trim();
      const { data: targetProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (!targetProfile) {
        return NextResponse.json(
          { error: "No registered user found with that email" },
          { status: 404 }
        );
      }

      await admin.from("admins").upsert(
        {
          user_id: targetProfile.id,
          role: "editor",
          granted_by: actor.id,
        },
        { onConflict: "user_id" }
      );

      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "grant_editor_role",
        entityType: "admin",
        entityId: targetProfile.id,
        details: { email },
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === "remove_editor") {
      const targetUserId = String(body.userId || "");
      if (targetUserId === actor.id) {
        return NextResponse.json({ error: "Owner cannot remove self" }, { status: 400 });
      }
      await admin.from("admins").delete().eq("user_id", targetUserId).eq("role", "editor");
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: "revoke_editor_role",
        entityType: "admin",
        entityId: targetUserId,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "moderate_review") {
      const reviewId = String(body.reviewId || "");
      const approve = Boolean(body.approve);
      await admin
        .from("course_reviews")
        .update({ is_approved: approve })
        .eq("id", reviewId);
      await logAdminAction({
        actorId: actor.id,
        actorRole: actor.role,
        action: approve ? "approve_review" : "hide_review",
        entityType: "course_review",
        entityId: reviewId,
      });
      return NextResponse.json({ ok: true });
    }

    const parsed = settingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings values" }, { status: 400 });
    }

    for (const [key, val] of Object.entries(parsed.data)) {
      if (val === undefined) continue;
      await admin.from("site_settings").upsert(
        {
          key,
          value: val,
          is_public: true,
          updated_by: actor.id,
        },
        { onConflict: "key" }
      );
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "update_site_settings",
      entityType: "site_settings",
      details: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
