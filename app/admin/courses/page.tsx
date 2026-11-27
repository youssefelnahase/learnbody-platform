"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import type { CategorySlug, ContentStatus, Course, CourseLevel, Lesson, Module } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/types";

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState({
    slug: "",
    title_en: "",
    title_ar: "",
    description_en: "",
    category: "physiology" as CategorySlug,
    level: "beginner" as CourseLevel,
    price_egp: 75,
    old_price_egp: "",
    status: "draft" as ContentStatus,
  });

  const loadData = async () => {
    setLoading(true);
    const res = await fetch("/api/admin/courses");
    if (res.ok) {
      const data = (await res.json()) as {
        courses?: Course[];
        modules?: Module[];
        lessons?: Lesson[];
      };
      setCourses(data.courses ?? []);
      setModules(data.modules ?? []);
      setLessons(data.lessons ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const res = await fetch("/api/admin/courses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        title_ar: form.title_ar || null,
        old_price_egp: form.old_price_egp ? Number(form.old_price_egp) : null,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to create course");
      return;
    }
    setForm({
      slug: "",
      title_en: "",
      title_ar: "",
      description_en: "",
      category: "physiology",
      level: "beginner",
      price_egp: 75,
      old_price_egp: "",
      status: "draft",
    });
    setMessage("Course created with initial Module 1.");
    await loadData();
  };

  const handleMoveModule = async (courseId: string, modIndex: number, dir: -1 | 1) => {
    const courseMods = modules
      .filter((m) => m.course_id === courseId)
      .sort((a, b) => a.sort_order - b.sort_order);
    const targetIdx = modIndex + dir;
    if (targetIdx < 0 || targetIdx >= courseMods.length) return;
    const copy = [...courseMods];
    const [moved] = copy.splice(modIndex, 1);
    copy.splice(targetIdx, 0, moved);

    await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reorder_modules",
        courseId,
        moduleIds: copy.map((m) => m.id),
      }),
    });
    await loadData();
  };

  const handleQuickStatus = async (courseId: string, status: ContentStatus) => {
    await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: courseId, status }),
    });
    await loadData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this course and its modules/lessons?")) return;
    await fetch(`/api/admin/courses?id=${id}`, { method: "DELETE" });
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Create Course Form */}
      <form onSubmit={handleCreate} className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">Create New Course</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="text"
            required
            placeholder="Slug (e.g. renal-physiology)"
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
            placeholder="Title (Arabic optional)"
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
            value={form.level}
            onChange={(e) => setForm({ ...form, level: e.target.value as CourseLevel })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={form.price_egp}
              onChange={(e) => setForm({ ...form, price_egp: Number(e.target.value) })}
              placeholder="Price EGP"
              className="w-1/2 h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              min={0}
              value={form.old_price_egp}
              onChange={(e) => setForm({ ...form, old_price_egp: e.target.value })}
              placeholder="Old Price (optional)"
              className="w-1/2 h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>
        </div>
        <textarea
          rows={2}
          placeholder="Description (English)"
          value={form.description_en}
          onChange={(e) => setForm({ ...form, description_en: e.target.value })}
          className="w-full rounded-xl border border-slate-200 p-3 text-sm"
        />
        <div className="flex items-center gap-3">
          <button type="submit" className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="h-4 w-4" />
            <span>Create Course</span>
          </button>
          {message && <span className="text-xs font-semibold text-[#10B981]">{message}</span>}
        </div>
      </form>

      {/* Courses List */}
      <div className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">All Courses ({courses.length})</h2>
        {loading ? (
          <p className="text-sm text-[#5A6B7C]">Loading courses...</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {courses.map((course) => {
              const courseMods = modules
                .filter((m) => m.course_id === course.id)
                .sort((a, b) => a.sort_order - b.sort_order);
              const courseModIds = new Set(courseMods.map((m) => m.id));
              const courseLessons = lessons.filter((l) => courseModIds.has(l.module_id));
              const publishedLessonCount = courseLessons.filter((l) => l.status === "published").length;

              return (
                <div key={course.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#0F2640]">
                        {course.title_en}{" "}
                        <span className="text-xs font-normal text-[#5A6B7C]">({course.slug})</span>
                      </p>
                      <p className="text-xs text-[#5A6B7C] capitalize font-latin">
                        {CATEGORY_LABELS[course.category]} • {course.level} • EGP {course.price_egp}
                        {course.old_price_egp ? ` (was EGP ${course.old_price_egp})` : ""} •{" "}
                        {publishedLessonCount}/{courseLessons.length} lessons published
                      </p>
                      {course.status === "published" && publishedLessonCount === 0 && (
                        <p className="text-[11px] font-semibold text-amber-700 mt-0.5">
                          Warning: Course is Published while 0 lessons are Published — open /admin/lessons to publish the lesson after medical review.
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`/courses/${course.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline px-1.5"
                      >
                        <span>Preview</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <select
                        value={course.status}
                        onChange={(e) =>
                          handleQuickStatus(course.id, e.target.value as ContentStatus)
                        }
                        className="h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                      >
                        <option value="draft">Draft</option>
                        <option value="in_review">In Review</option>
                        <option value="coming_soon">Coming Soon</option>
                        <option value="published">Published</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleDelete(course.id)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Delete course"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {courseMods.length > 0 && (
                    <div className="pl-4 border-l-2 border-[#E8D5B7] space-y-1">
                      {courseMods.map((mod, idx) => {
                        const modLessons = lessons.filter((l) => l.module_id === mod.id);
                        return (
                          <div
                            key={mod.id}
                            className="flex items-center justify-between text-xs text-[#5A6B7C] py-1"
                          >
                            <span>
                              {mod.title_en} ({modLessons.length} lessons)
                            </span>
                            {courseMods.length > 1 && (
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleMoveModule(course.id, idx, -1)}
                                  className="p-1 hover:text-[#0F2640] cursor-pointer"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveModule(course.id, idx, 1)}
                                  className="p-1 hover:text-[#0F2640] cursor-pointer"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
