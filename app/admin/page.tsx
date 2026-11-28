import React from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export default async function AdminDashboardPage() {
  const admin = createAdminSupabaseClient();

  const [
    { data: purchases },
    { count: studentsCount },
    { data: lessons },
    { data: progressRows },
    { data: modules },
    { data: courses },
  ] = await Promise.all([
    admin.from("purchases").select("course_id, price_paid_egp, status, purchased_at"),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("lessons").select("id, module_id, slug, title_en, status, created_at").order("created_at", { ascending: false }),
    admin.from("lesson_progress").select("completed, video_watched_pct"),
    admin.from("modules").select("id, course_id"),
    admin.from("courses").select("id, title_en, category"),
  ]);

  const activePurchases = (purchases ?? []).filter((p) =>
    ["paid", "manual_grant"].includes(p.status)
  );
  const totalRevenue = activePurchases.reduce((sum, p) => sum + (p.price_paid_egp || 0), 0);

  const publishedCount = (lessons ?? []).filter((l) => l.status === "published").length;
  const inReviewCount = (lessons ?? []).filter((l) => l.status === "in_review").length;

  const avgCompletion =
    progressRows && progressRows.length > 0
      ? Math.round(
          progressRows.reduce(
            (sum, r) => sum + (r.completed ? 100 : r.video_watched_pct || 0),
            0
          ) / progressRows.length
        )
      : 0;

  // Build 7-day revenue series
  const today = new Date();
  const days = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - idx));
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { weekday: "short" });
    const amount = activePurchases
      .filter((p) => p.purchased_at.slice(0, 10) === iso)
      .reduce((s, p) => s + (p.price_paid_egp || 0), 0);
    return { iso, label, amount };
  });
  const maxRevenueDay = Math.max(...days.map((d) => d.amount), 100);

  const moduleCourseMap = new Map((modules ?? []).map((m) => [m.id, m.course_id]));
  const courseMap = new Map((courses ?? []).map((c) => [c.id, c]));

  const revenueByCourse = new Map<string, { revenue: number; students: number }>();
  for (const p of activePurchases) {
    if (!p.course_id) continue;
    const prev = revenueByCourse.get(p.course_id) ?? { revenue: 0, students: 0 };
    revenueByCourse.set(p.course_id, {
      revenue: prev.revenue + (p.price_paid_egp || 0),
      students: prev.students + 1,
    });
  }

  const topCourses = (courses ?? [])
    .map((c) => ({
      id: c.id,
      title: c.title_en,
      ...(revenueByCourse.get(c.id) ?? { revenue: 0, students: 0 }),
    }))
    .sort((a, b) => b.revenue - a.revenue || b.students - a.students)
    .slice(0, 3);

  const statusBadge = (status: string) => {
    if (status === "published")
      return "bg-[#10B981]/15 text-[#047857]";
    if (status === "in_review")
      return "bg-amber-100 text-amber-800";
    if (status === "coming_soon")
      return "bg-sky-100 text-sky-800";
    return "bg-slate-200 text-[#5A6B7C]";
  };

  return (
    <div className="space-y-6">
      {/* 4 KPI Stat Cards (matching mockup 08) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="lb-card p-5 space-y-1">
          <p className="text-xs text-[#5A6B7C]">Total revenue</p>
          <p className="text-2xl font-extrabold text-[#0F2640] font-latin">
            EGP {totalRevenue.toLocaleString()}
          </p>
          <p className="text-xs font-semibold text-[#10B981]">
            {activePurchases.length} orders
          </p>
        </div>

        <div className="lb-card p-5 space-y-1">
          <p className="text-xs text-[#5A6B7C]">Students</p>
          <p className="text-2xl font-extrabold text-[#0F2640] font-latin">
            {(studentsCount ?? 0).toLocaleString()}
          </p>
          <p className="text-xs font-semibold text-[#10B981]">Registered accounts</p>
        </div>

        <div className="lb-card p-5 space-y-1">
          <p className="text-xs text-[#5A6B7C]">Lessons published</p>
          <p className="text-2xl font-extrabold text-[#0F2640] font-latin">{publishedCount}</p>
          <p className="text-xs font-semibold text-amber-600">{inReviewCount} in review</p>
        </div>

        <div className="lb-card p-5 space-y-1">
          <p className="text-xs text-[#5A6B7C]">Avg. completion</p>
          <p className="text-2xl font-extrabold text-[#0F2640] font-latin">{avgCompletion}%</p>
          <p className="text-xs font-semibold text-[#10B981]">Across active learners</p>
        </div>
      </div>

      {/* Revenue Chart + Top Lessons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 lb-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F2640]">Revenue — last 7 days</h2>
            <span className="text-xs font-bold text-[#5A6B7C] font-latin">EGP</span>
          </div>

          <div className="h-44 flex items-end gap-3 pt-4 border-b border-slate-200 pb-2">
            {days.map((d) => {
              const heightPct = d.amount > 0 ? Math.max(12, Math.round((d.amount / maxRevenueDay) * 100)) : 8;
              const isPeak = d.amount > 0 && d.amount === Math.max(...days.map((x) => x.amount));
              return (
                <div key={d.iso} className="flex-1 flex flex-col items-center justify-end h-full gap-2">
                  <div
                    title={`${d.label}: EGP ${d.amount}`}
                    className={`w-full max-w-[36px] rounded-t-md transition-all ${
                      isPeak ? "bg-[#C9A84C]" : d.amount > 0 ? "bg-[#1B3A5C]" : "bg-slate-200"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#5A6B7C] font-latin">
            {days.map((d) => (
              <span key={d.iso} className="flex-1 text-center">
                {d.label}
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 lb-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F2640]">Top modules</h2>
          <div className="space-y-4">
            {topCourses.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F2640] truncate">{c.title}</p>
                  <p className="text-xs text-[#5A6B7C] font-latin">{c.students} enrolled</p>
                </div>
                <span className="text-sm font-extrabold text-[#0F2640] font-latin shrink-0">
                  EGP {c.revenue.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Lessons Table */}
      <div className="lb-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2640]">Recent lessons</h2>
          <Link href="/admin/lessons" className="text-xs font-bold text-[#0284C7] hover:underline">
            View all →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
                <th className="py-2.5 pr-4">Lesson</th>
                <th className="py-2.5 pr-4">Module</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Students</th>
                <th className="py-2.5 pr-4">Revenue</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(lessons ?? []).slice(0, 8).map((lesson) => {
                const courseId = moduleCourseMap.get(lesson.module_id);
                const course = courseId ? courseMap.get(courseId) : undefined;
                const stats = courseId ? revenueByCourse.get(courseId) : undefined;

                return (
                  <tr key={lesson.id} className="hover:bg-slate-50/60">
                    <td className="py-3 pr-4 font-bold text-[#0F2640]">{lesson.title_en}</td>
                    <td className="py-3 pr-4 text-[#5A6B7C] capitalize">
                      {course?.category ?? "—"}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${statusBadge(
                          lesson.status
                        )}`}
                      >
                        {lesson.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-latin text-[#5A6B7C]">
                      {stats?.students ? stats.students : "—"}
                    </td>
                    <td className="py-3 pr-4 font-latin font-bold text-[#0F2640]">
                      {stats?.revenue ? `EGP ${stats.revenue}` : "—"}
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        href={`/admin/lessons?edit=${lesson.id}`}
                        className="inline-flex items-center text-[#5A6B7C] hover:text-[#0F2640]"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-[#5A6B7C]">
        Tip: publish a lesson only after your medical review — drafts and in-review items never appear on the public site.
      </p>
    </div>
  );
}
