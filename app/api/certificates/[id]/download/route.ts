import { NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { signR2GetUrl } from "@/lib/r2";

/**
 * GET /api/certificates/[id]/download — short-lived signed URL for a
 * certificate PDF in the private R2 bucket.
 *
 * The certificate must belong to the requesting user (admins may
 * download any certificate, e.g. from the admin Certificates list).
 * The PDF itself is never public; the signed URL expires in 15 min.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const admin = createAdminSupabaseClient();

    const { data: cert, error } = await admin
      .from("certificates")
      .select("id, user_id, module_id, r2_pdf_key")
      .eq("id", id)
      .maybeSingle();
    if (error || !cert) {
      return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
    }
    if (cert.user_id !== user.id && !user.role) {
      return NextResponse.json({ error: "This certificate is not yours" }, { status: 403 });
    }

    const { data: course } = await admin
      .from("courses")
      .select("slug")
      .eq("id", cert.module_id)
      .maybeSingle();

    const downloadUrl = await signR2GetUrl(
      cert.r2_pdf_key as string,
      900,
      `learnbody-certificate-${(course?.slug as string | undefined) ?? "module"}.pdf`
    );
    return NextResponse.json({ downloadUrl });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare download" },
      { status: 500 }
    );
  }
}
