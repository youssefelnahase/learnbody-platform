"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

interface AdminExamAttempt {
  id: string;
  user_id: string;
  module_id: string;
  score: number;
  total: number;
  passed: boolean;
  created_at: string;
  studentName: string;
  studentEmail: string;
  moduleTitle: string;
  moduleSlug: string;
}

/**
 * Admin → Final exams: per-module attempts list (student, score,
 * passed, date). Filter by module; ?moduleId=<courses.id> (linked
 * from the Modules admin) pre-selects the filter.
 */
export default function AdminExamsPage() {
  const [attempts, setAttempts] = useState<AdminExamAttempt[]>([]);
  const [filterModule, setFilterModule] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const moduleId = params.get("moduleId");
    if (moduleId) setFilterModule(moduleId);
    const load = async () => {
      const res = await fetch("/api/admin/exams", { cache: "no-store" });
      if (!res.ok) {
        const e = (await res.json().catch(() => ({}))) as { error?: string };
        setError(e.error || "Admin permission required");
        setLoading(false);
        return;
      }
      const d = (await res.json()) as { attempts?: AdminExamAttempt[] };
      setAttempts(d.attempts ?? []);
      setLoading(false);
    };
    void load();
  }, []);

  const modules = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of attempts) {
      if (!map.has(a.module_id)) map.set(a.module_id, a.moduleTitle);
    }
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [attempts]);

  const visible = filterModule === "all" ? attempts : attempts.filter((a) => a.module_id === filterModule);
  const passedCount = visible.filter((a) => a.passed).length;

  return (
    <div className="space-y-6">
      <div className="lb-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F2640]">
            Final Exam Attempts ({visible.length}
            {filterModule !== "all" ? ` — ${passedCount} passed` : ""})
          </h2>
          <select
            value={filterModule}
            onChange={(e) => setFilterModule(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
          >
            <option value="all">All modules</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-[#5A6B7C]">
          Every finished final-exam attempt is recorded here. The exam opens at 90% of lessons
          completed and passes at 75% (both set per module in the Modules admin).
        </p>
        {loading ? (
          <p className="text-sm text-[#5A6B7C]">Loading attempts...</p>
        ) : error ? (
          <p className="text-sm font-medium text-red-600">{error}</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-[#5A6B7C]">
            No final-exam attempts yet — the first one appears here when a student submits an exam.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-[#5A6B7C] border-b border-slate-200">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Module</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Result</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-[#0F2640]">{a.studentName}</p>
                      <p className="text-xs text-[#5A6B7C]">{a.studentEmail}</p>
                    </td>
                    <td className="py-3 pr-3">
                      {a.moduleSlug ? (
                        <Link
                          href={`/modules/${a.moduleSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[#0284C7] hover:underline"
                        >
                          {a.moduleTitle}
                        </Link>
                      ) : (
                        <span className="font-semibold text-[#0F2640]">{a.moduleTitle}</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 font-bold text-[#0F2640] font-latin">
                      {a.score} / {a.total} (
                      {a.total > 0 ? Math.round((a.score / a.total) * 100) : 0}%)
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          a.passed ? "bg-[#10B981]/15 text-[#047857]" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {a.passed ? "Passed" : "Failed"}
                      </span>
                    </td>
                    <td className="py-3 text-[#5A6B7C] font-latin">
                      {new Date(a.created_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}{" "}
                      {new Date(a.created_at).toLocaleTimeString("en-GB", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
