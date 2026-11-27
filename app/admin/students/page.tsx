"use client";

import React, { useEffect, useState } from "react";
import { Download, KeyRound, Search } from "lucide-react";

interface StudentItem {
  id: string;
  name: string;
  email: string;
  created_at: string;
  enrolledCourses: Array<{ courseId: string; title: string; status: string }>;
  completedLessons: number;
  lastActivity: string;
}

interface CourseOption {
  id: string;
  slug: string;
  title_en: string;
  status: string;
}

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [query, setQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (search = "") => {
    setError(null);
    const res = await fetch(`/api/admin/students?q=${encodeURIComponent(search)}`);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setError(err.error || "Owner permission required");
      return;
    }
    const data = (await res.json()) as {
      students?: StudentItem[];
      courses?: CourseOption[];
    };
    setStudents(data.students ?? []);
    setCourses(data.courses ?? []);
    if (!selectedUserId && data.students?.[0]?.id) setSelectedUserId(data.students[0].id);
    if (!selectedCourseId && data.courses?.[0]?.id) setSelectedCourseId(data.courses[0].id);
  };

  useEffect(() => {
    load();
  }, []);

  const handleGrantAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setError(null);
    const res = await fetch("/api/admin/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: selectedUserId,
        courseId: selectedCourseId,
        pricePaidEgp: 0,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error || "Could not grant access");
      return;
    }
    setMsg("Manual access granted! The student can now test all MCQs, flashcards, and watermarked PDF download.");
    await load(query);
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-xl bg-[#10B981]/15 px-4 py-3 text-xs font-semibold text-[#047857]">
          {msg}
        </div>
      )}

      {/* Manual Grant Access Tool (for testing post-purchase UX before payment launch) */}
      <form onSubmit={handleGrantAccess} className="lb-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#C9A84C]" />
          <h2 className="text-base font-bold text-[#0F2640]">
            Grant Manual Course Access (Testing & Comp Access)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name ? `${s.name} (${s.email})` : s.email}
              </option>
            ))}
          </select>

          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title_en} ({c.status})
              </option>
            ))}
          </select>

          <button type="submit" className="lb-btn-gold h-10 px-5 text-xs cursor-pointer">
            Grant Full Access
          </button>
        </div>
      </form>

      {/* Search + CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A6B7C]" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              load(e.target.value);
            }}
            placeholder="Search students by name or email..."
            className="w-full h-10 rounded-full border border-slate-200 bg-white pl-10 pr-4 text-xs"
          />
        </div>

        <a
          href="/api/admin/students?format=csv"
          className="lb-btn-outline-navy h-10 px-4 text-xs inline-flex items-center gap-1.5"
        >
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </a>
      </div>

      {/* Students Table */}
      <div className="lb-card p-6 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
              <th className="py-2.5 pr-4">Name</th>
              <th className="py-2.5 pr-4">Email</th>
              <th className="py-2.5 pr-4">Joined</th>
              <th className="py-2.5 pr-4">Enrolled</th>
              <th className="py-2.5 pr-4">Completed</th>
              <th className="py-2.5">Last Activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => (
              <tr key={s.id}>
                <td className="py-3 pr-4 font-bold text-[#0F2640]">
                  {s.name?.trim() || s.email.split("@")[0]}
                </td>
                <td className="py-3 pr-4 text-xs font-latin text-[#5A6B7C]">{s.email}</td>
                <td className="py-3 pr-4 text-xs font-latin text-[#5A6B7C]">
                  {s.created_at.slice(0, 10)}
                </td>
                <td className="py-3 pr-4 text-xs text-[#0F2640]">
                  {s.enrolledCourses.length > 0
                    ? s.enrolledCourses.map((c) => c.title).join(", ")
                    : "None"}
                </td>
                <td className="py-3 pr-4 text-xs font-latin">{s.completedLessons}</td>
                <td className="py-3 text-xs font-latin text-[#5A6B7C]">
                  {s.lastActivity.slice(0, 10)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
