import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { AdminRole } from "@/lib/types";

export interface AuthSessionUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole | null;
}

export async function getCurrentUser(): Promise<AuthSessionUser | null> {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const admin = createAdminSupabaseClient();
    const [{ data: profile }, { data: adminRow }] = await Promise.all([
      admin.from("profiles").select("name, email").eq("id", user.id).maybeSingle(),
      admin.from("admins").select("role").eq("user_id", user.id).maybeSingle(),
    ]);

    return {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      name: profile?.name ?? (user.user_metadata?.name as string | undefined) ?? "",
      role: (adminRow?.role as AdminRole | undefined) ?? null,
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<AuthSessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Unauthorized", 401);
  }
  return user;
}

export async function requireAdmin(): Promise<AuthSessionUser & { role: AdminRole }> {
  const user = await requireUser();
  if (!user.role) {
    throw new AuthError("Forbidden: admin access required", 403);
  }
  return user as AuthSessionUser & { role: AdminRole };
}

export async function requireOwner(): Promise<AuthSessionUser & { role: "owner" }> {
  const user = await requireAdmin();
  if (user.role !== "owner") {
    throw new AuthError("Forbidden: owner role required", 403);
  }
  return user as AuthSessionUser & { role: "owner" };
}

export async function logAdminAction(params: {
  actorId: string;
  actorRole: AdminRole;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    const admin = createAdminSupabaseClient();
    await admin.from("audit_logs").insert({
      actor_id: params.actorId,
      actor_role: params.actorRole,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      details: params.details ?? {},
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "audit_log_insert_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
