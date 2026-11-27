import { NextResponse } from "next/server";
import { requireOwner, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    await requireOwner();
    const { searchParams } = new URL(request.url);
    const exportWaitlist = searchParams.get("export") === "waitlist";

    const admin = createAdminSupabaseClient();
    const [{ data: orders }, { data: waitlist }, { data: profiles }, { data: courses }] =
      await Promise.all([
        admin.from("purchases").select("*").order("purchased_at", { ascending: false }),
        admin.from("waitlist").select("*").order("created_at", { ascending: false }),
        admin.from("profiles").select("id, name, email"),
        admin.from("courses").select("id, slug, title_en"),
      ]);

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const courseMap = new Map((courses ?? []).map((c) => [c.id, c]));

    if (exportWaitlist) {
      const header = "Email,Course,Locale,Joined\n";
      const rows = (waitlist ?? [])
        .map((w) =>
          [
            `"${w.email}"`,
            `"${w.product_or_course}"`,
            w.locale,
            w.created_at.slice(0, 10),
          ].join(",")
        )
        .join("\n");
      return new NextResponse(header + rows, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="learnbody-waitlist.csv"',
        },
      });
    }

    const enrichedOrders = (orders ?? []).map((o) => ({
      ...o,
      studentEmail: profileMap.get(o.user_id)?.email ?? "Unknown",
      studentName: profileMap.get(o.user_id)?.name ?? "",
      courseTitle: (o.course_id && courseMap.get(o.course_id)?.title_en) || "Course",
    }));

    return NextResponse.json({
      orders: enrichedOrders,
      waitlist: waitlist ?? [],
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 });
  }
}
