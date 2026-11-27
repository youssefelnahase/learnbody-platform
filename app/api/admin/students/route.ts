import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner, logAdminAction, AuthError } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const grantSchema = z.object({
  userId: z.string().uuid(),
  courseId: z.string().uuid(),
  pricePaidEgp: z.number().int().min(0).default(0),
});

export async function GET(request: Request) {
  try {
    await requireOwner();
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format");
    const q = (searchParams.get("q") || "").toLowerCase().trim();

    const admin = createAdminSupabaseClient();
    const [{ data: profiles }, { data: purchases }, { data: progressRows }, { data: courses }] =
      await Promise.all([
        admin.from("profiles").select("*").order("created_at", { ascending: false }),
        admin.from("purchases").select("*").in("status", ["paid", "manual_grant"]),
        admin.from("lesson_progress").select("*"),
        admin.from("courses").select("id, slug, title_en, status"),
      ]);

    const courseMap = new Map((courses ?? []).map((c) => [c.id, c]));

    let students = (profiles ?? []).map((p) => {
      const userPurchases = (purchases ?? []).filter((o) => o.user_id === p.id);
      const userProg = (progressRows ?? []).filter((r) => r.user_id === p.id);
      const lastActivity = userProg.reduce((latest, r) => {
        return r.last_accessed_at > latest ? r.last_accessed_at : latest;
      }, p.created_at);

      return {
        id: p.id,
        name: p.name,
        email: p.email,
        created_at: p.created_at,
        enrolledCourses: userPurchases.map((o) => ({
          courseId: o.course_id,
          title: (o.course_id && courseMap.get(o.course_id)?.title_en) || "Course",
          status: o.status,
        })),
        completedLessons: userProg.filter((r) => r.completed).length,
        lastActivity,
      };
    });

    if (q) {
      students = students.filter(
        (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
      );
    }

    if (format === "csv") {
      const header = "ID,Name,Email,Joined,Enrolled Courses,Completed Lessons,Last Activity\n";
      const rows = students
        .map((s) =>
          [
            s.id,
            `"${(s.name || "").replace(/"/g, '""')}"`,
            `"${s.email.replace(/"/g, '""')}"`,
            s.created_at.slice(0, 10),
            `"${s.enrolledCourses.map((c) => c.title).join("; ").replace(/"/g, '""')}"`,
            s.completedLessons,
            s.lastActivity.slice(0, 10),
          ].join(",")
        )
        .join("\n");

      return new NextResponse(header + rows, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="learnbody-students.csv"',
        },
      });
    }

    return NextResponse.json({ students, courses: courses ?? [] });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load students" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireOwner();
    const body = await request.json();
    const parsed = grantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid grant payload" }, { status: 400 });
    }

    const admin = createAdminSupabaseClient();
    const { data: purchase, error } = await admin
      .from("purchases")
      .insert({
        user_id: parsed.data.userId,
        course_id: parsed.data.courseId,
        price_paid_egp: parsed.data.pricePaidEgp,
        payment_provider: "manual",
        status: "manual_grant",
        granted_by: actor.id,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logAdminAction({
      actorId: actor.id,
      actorRole: actor.role,
      action: "grant_manual_access",
      entityType: "purchase",
      entityId: purchase.id,
      details: { userId: parsed.data.userId, courseId: parsed.data.courseId },
    });

    return NextResponse.json({ purchase });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to grant access" }, { status: 500 });
  }
}
