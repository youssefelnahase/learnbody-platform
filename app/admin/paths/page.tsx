"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Plus, Save, Trash2 } from "lucide-react";
import type { CategorySlug, LearningPath } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/types";

interface CourseOption {
  id: string;
  slug: string;
  title_en: string;
  category: CategorySlug;
  status: string;
}

const emptyPathForm = () => ({
  id: "",
  slug: "",
  title_en: "",
  title_ar: "",
  description_en: "",
  description_ar: "",
  category: "physiology" as CategorySlug,
  total_hours: 1,
  status: "coming_soon" as "draft" | "coming_soon" | "published",
  sort_order: 1,
  course_ids: [] as string[],
});

export default function AdminPathsPage() {
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [form, setForm] = useState(emptyPathForm);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/admin/paths");
    if (res.ok) {
      const data = (await res.json()) as {
        paths?: LearningPath[];
        courses?: CourseOption[];
      };
      setPaths(data.paths ?? []);
      setCourses(data.courses ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const toggleCourse = (courseId: string) => {
    setForm((prev) => ({
      ...prev,
      course_ids: prev.course_ids.includes(courseId)
        ? prev.course_ids.filter((id) => id !== courseId)
        : [...prev.course_ids, courseId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const payload = {
      ...(form.id ? { id: form.id } : {}),
      slug: form.slug,
      title_en: form.title_en,
      title_ar: form.title_ar || null,
      description_en: form.description_en,
      description_ar: form.description_ar || null,
      category: form.category,
      total_hours: Number(form.total_hours) || 1,
      status: form.status,
      sort_order: Number(form.sort_order) || 1,
      course_ids: form.course_ids,
    };

    const res = await fetch("/api/admin/paths", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error || "Save failed");
      return;
    }
    setMessage(form.id ? "Learning path updated." : "Learning path created.");
    setForm(emptyPathForm());
    await load();
  };

  const startEdit = (lp: LearningPath) => {
    setMessage(null);
    setError(null);
    setForm({
      id: lp.id,
      slug: lp.slug,
      title_en: lp.title_en,
      title_ar: lp.title_ar ?? "",
      description_en: lp.description_en,
      description_ar: lp.description_ar ?? "",
      category: (lp.category ?? "physiology") as CategorySlug,
      total_hours: lp.total_hours,
      status: lp.status,
      sort_order: lp.sort_order,
      course_ids: Array.isArray(lp.course_ids) ? lp.course_ids : [],
    });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this learning path?")) return;
    await fetch(`/api/admin/paths?id=${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl bg-[#10B981]/15 px-4 py-3 text-xs font-semibold text-[#047857]">
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="lb-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2640]">
            {form.id ? "Edit Learning Path" : "Create Learning Path"}
          </h2>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(emptyPathForm())}
              className="text-xs font-semibold text-[#5A6B7C] hover:underline cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="text"
            required
            placeholder="Slug (e.g. anatomy-foundations)"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Title (English)"
            value={form.title_en}
            onChange={(e) => setForm({ ...form, title_en: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <input
            type="text"
            placeholder="Title (Arabic)"
            value={form.title_ar}
            onChange={(e) => setForm({ ...form, title_ar: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as CategorySlug })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="physiology">Physiology</option>
            <option value="anatomy">Anatomy</option>
            <option value="internal">Internal Medicine</option>
            <option value="cardiology">Cardiology</option>
            <option value="pharma">Pharmacology</option>
          </select>
          <select
            value={form.status}
            onChange={(e) =>
              setForm({ ...form, status: e.target.value as "draft" | "coming_soon" | "published" })
            }
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="draft">Draft</option>
            <option value="coming_soon">Coming Soon</option>
            <option value="published">Published</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.5"
              min={0.5}
              value={form.total_hours}
              onChange={(e) => setForm({ ...form, total_hours: Number(e.target.value) })}
              placeholder="Hours"
              className="w-1/2 h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              min={1}
              value={form.sort_order}
              onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
              placeholder="Order"
              className="w-1/2 h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <textarea
            rows={2}
            placeholder="Description (English)"
            value={form.description_en}
            onChange={(e) => setForm({ ...form, description_en: e.target.value })}
            className="rounded-xl border border-slate-200 p-3 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Description (Arabic)"
            value={form.description_ar}
            onChange={(e) => setForm({ ...form, description_ar: e.target.value })}
            className="rounded-xl border border-slate-200 p-3 text-sm"
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[#0F2640]">
            Included Courses ({form.course_ids.length} selected)
          </p>
          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {courses.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-xs text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.course_ids.includes(c.id)}
                  onChange={() => toggleCourse(c.id)}
                />
                <span className="truncate">
                  {c.title_en} ({c.status})
                </span>
              </label>
            ))}
          </div>
        </div>

        <button type="submit" className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
          {form.id ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{form.id ? "Save Changes" : "Create Learning Path"}</span>
        </button>
      </form>

      <div className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">All Learning Paths ({paths.length})</h2>
        {loading ? (
          <p className="text-sm text-[#5A6B7C]">Loading...</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {paths.map((lp) => (
              <div key={lp.id} className="py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#0F2640]">
                    {lp.title_en}{" "}
                    <span className="text-xs font-normal text-[#5A6B7C]">({lp.slug})</span>
                  </p>
                  <p className="text-xs text-[#5A6B7C] font-latin">
                    {lp.category ? CATEGORY_LABELS[lp.category] : "All categories"} •{" "}
                    {(lp.course_ids ?? []).length} courses • {lp.total_hours}h •{" "}
                    <span className="font-bold capitalize">{lp.status.replace("_", " ")}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`/learning-paths/${lp.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline px-2"
                  >
                    <span>Preview</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => startEdit(lp)}
                    className="lb-btn-outline-navy h-8 px-3 text-xs cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(lp.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                    title="Delete path"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
