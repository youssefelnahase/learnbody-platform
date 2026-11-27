import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const discountSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  pct_off: z.number().int().min(1).max(100),
  valid_from: z.string().nullable().optional(),
  valid_to: z.string().nullable().optional(),
  max_uses: z.number().int().min(1).nullable().optional(),
  is_active: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireOwner();
    const admin = createAdminSupabaseClient();
    const { data } = await admin
      .from("discounts")
      .select("*")
      .order("created_at", { ascending: false });
    return NextResponse.json({ discounts: data ?? [] });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load discounts" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireOwner();
    const body = await request.json();
    const parsed = discountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid discount input" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from("discounts")
      .insert(parsed.data)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "create_discount",
      entityType: "discount",
      entityId: data.id,
      details: { code: data.code, pct_off: data.pct_off },
    });

    return NextResponse.json({ discount: data });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create discount" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireOwner();
    const body = (await request.json()) as Record<string, any>;
    const id = String(body?.id || "");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from("discounts")
      .update({ is_active: Boolean(body.is_active) })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "toggle_discount",
      entityType: "discount",
      entityId: id,
      details: { is_active: data.is_active },
    });

    return NextResponse.json({ discount: data });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update discount" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireOwner();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const admin = createAdminSupabaseClient();
    await admin.from("discounts").delete().eq("id", id);

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "delete_discount",
      entityType: "discount",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete discount" }, { status: 500 });
  }
}
