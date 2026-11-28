"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import type { AccessLevel, ContentStatus, Course, Lesson, Module } from "@/lib/types";
import { useI18n } from "@/components/I18nProvider";
import { AdminStatusBadge } from "@/components/AdminUI";

/**
 * v3 Admin → Modules. A `courses` row IS a module (a body system such as
 * CNS); the `modules`-table rows listed under it are its SUBJECTS
 * (Physiology, Anatomy, ...). Subjects can be created, renamed and
 * deleted here; lessons live in /admin/lessons under their subject.
 */
export default function AdminCoursesPage() {
  const { t } = useI18n();
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  // §14 — the create form shows only module-relevant fields. The
  // course leftovers (category, level, old "was" price, badge,
  // instructor, rating) are gone from the UI; the DB columns stay and
  // the API defaults them. Thumbnail, exam config and full descriptions
  // are edited in the module builder (/admin/modules/[id]).
  const [form, setForm] = useState({
    slug: "",
    title_en: "",
    title_ar: "",
    description_en: "",
    description_ar: "",
    price_egp: 0,
    status: "draft" as ContentStatus,
    // v3 §12 — free-access level for the new module.
    access_level: "paid" as AccessLevel,
  });

  // Per-module "add subject" free-access draft, keyed by module id.
  const [newSubjectAccess, setNewSubjectAccess] = useState<Record<string, AccessLevel>>({});
  // Per-module "add subject" draft titles, keyed by module (course) id.
  const [newSubjectTitle, setNewSubjectTitle] = useState<Record<string, string>>({});
  const [newSubjectTitleAr, setNewSubjectTitleAr] = useState<Record<string, string>>({});
  // Subject currently being renamed: id -> draft titles.
  const [editingSubject, setEditingSubject] = useState<{
    id: string;
    title_en: string;
    title_ar: string;
    access_level: AccessLevel;
  } | null>(null);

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
        description_ar: form.description_ar || null,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to create module");
      return;
    }
    setForm({
      slug: "",
      title_en: "",
      title_ar: "",
      description_en: "",
      description_ar: "",
      price_egp: 0,
      status: "draft",
      access_level: "paid",
    });
    setMessage("Module created with an initial Subject 1.");
    await loadData();
  };

  const handleCreateSubject = async (courseId: string) => {
    const titleEn = (newSubjectTitle[courseId] ?? "").trim();
    if (!titleEn) return;
    setMessage(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_subject",
        courseId,
        title_en: titleEn,
        title_ar: (newSubjectTitleAr[courseId] ?? "").trim() || null,
        access_level: newSubjectAccess[courseId] ?? "paid",
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to create subject");
      return;
    }
    setNewSubjectTitle((prev) => ({ ...prev, [courseId]: "" }));
    setNewSubjectTitleAr((prev) => ({ ...prev, [courseId]: "" }));
    setNewSubjectAccess((prev) => ({ ...prev, [courseId]: "paid" }));
    setMessage(`Subject "${titleEn}" created.`);
    await loadData();
  };

  const handleRenameSubject = async () => {
    if (!editingSubject) return;
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_subject",
        id: editingSubject.id,
        title_en: editingSubject.title_en.trim(),
        title_ar: editingSubject.title_ar.trim(),
        access_level: editingSubject.access_level,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to rename subject");
      return;
    }
    setEditingSubject(null);
    setMessage("Subject renamed.");
    await loadData();
  };

  const handleDeleteSubject = async (subject: Module) => {
    const subjectLessons = lessons.filter((l) => l.module_id === subject.id).length;
    if (
      !confirm(
        `Delete subject "${subject.title_en}"?` +
          (subjectLessons > 0
            ? ` It has ${subjectLessons} lesson(s) — delete or move those lessons first.`
            : "")
      )
    ) {
      return;
    }
    await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_subject", id: subject.id }),
    });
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
        action: "reorder_subjects",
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

  // v3 §12 — free-access level for a whole module (marks every lesson
  // inside it free / video-only free unless the lesson is freer still).
  const handleSetAccessLevel = async (courseId: string, accessLevel: AccessLevel) => {
    setMessage(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: courseId, access_level: accessLevel }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to set free access");
      return;
    }
    setMessage(
      accessLevel === "full"
        ? "Module is now fully free — its lessons and final exam are open to everyone."
        : accessLevel === "video_only"
          ? "Module videos are now free — summaries, questions and flashcards stay behind the purchase."
          : "Module is now paid — its lessons are behind the purchase again."
    );
    await loadData();
  };

  const handleSetPrice = async (courseId: string, priceEgp: number) => {
    if (!Number.isFinite(priceEgp) || priceEgp < 0) return;
    setMessage(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: courseId, price_egp: Math.round(priceEgp) }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to set price");
      return;
    }
    setMessage(`Price set to EGP ${Math.round(priceEgp)}.`);
    await loadData();
  };

  // v3 Phase 3 — final-exam config: question count (blank = whole bank)
  // and pass mark (default 75%).
  const handleSetExamConfig = async (
    courseId: string,
    patch: { exam_question_count?: number | null; exam_pass_pct?: number }
  ) => {
    setMessage(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: courseId, ...patch }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMessage(data.error || "Failed to save exam config");
      return;
    }
    setMessage("Final exam config saved.");
    await loadData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this module and its subjects/lessons?")) return;
    await fetch(`/api/admin/courses?id=${id}`, { method: "DELETE" });
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Create Module Form */}
      <form onSubmit={handleCreate} className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">Create New Module</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="text"
            required
            placeholder="Slug (e.g. cns)"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Title (English, e.g. Central Nervous System)"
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
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as ContentStatus })}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F2640]"
          >
            <option value="draft">Draft</option>
            <option value="in_review">In Review</option>
            <option value="coming_soon">Coming Soon</option>
            <option value="published">Published</option>
          </select>
          {/* v3 §12 — free access for the new module. */}
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>{t.access.label}</span>
            <select
              value={form.access_level}
              onChange={(e) => setForm({ ...form, access_level: e.target.value as AccessLevel })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            >
              <option value="paid">{t.access.paid}</option>
              <option value="video_only">{t.access.videoOnly}</option>
              <option value="full">{t.access.fullyFree}</option>
            </select>
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={form.price_egp}
              onChange={(e) => setForm({ ...form, price_egp: Number(e.target.value) })}
              placeholder="Module price EGP (0 = not set yet)"
              title="Module price in EGP — set it in admin at publish time; 0 means no price yet and the module cannot be bought."
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm"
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
        <textarea
          rows={2}
          dir="rtl"
          placeholder="الوصف بالعربية (اختياري)"
          value={form.description_ar}
          onChange={(e) => setForm({ ...form, description_ar: e.target.value })}
          className="w-full rounded-xl border border-slate-200 p-3 text-sm"
        />
        <p className="text-xs text-[#5A6B7C]">
          A module with price 0 shows no price and cannot be bought until you set its price
          above — set the price when you publish it.
        </p>
        <div className="flex items-center gap-3">
          <button type="submit" className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="h-4 w-4" />
            <span>Create Module</span>
          </button>
          {message && <span className="text-xs font-semibold text-[#10B981]">{message}</span>}
        </div>
      </form>

      {/* Modules List */}
      <div className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">All Modules ({courses.length})</h2>
        {loading ? (
          <p className="text-sm text-[#5A6B7C]">Loading modules...</p>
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
                        <span className="text-xs font-normal text-[#5A6B7C]">({course.slug})</span>{" "}
                        <AdminStatusBadge status={course.status} />
                      </p>
                      <p className="text-xs text-[#5A6B7C] font-latin">
                        {course.price_egp > 0 ? `EGP ${course.price_egp}` : "No price set yet"} •{" "}
                        {publishedLessonCount}/{courseLessons.length} lessons published
                      </p>
                      {course.status === "published" && publishedLessonCount === 0 && (
                        <p className="text-[11px] font-semibold text-amber-700 mt-0.5">
                          Warning: Module is Published while 0 lessons are Published — open /admin/lessons to publish the lesson after medical review.
                        </p>
                      )}
                      {course.status === "published" && course.price_egp <= 0 && (
                        <p className="text-[11px] font-semibold text-amber-700 mt-0.5">
                          Warning: Module is Published with no price set — buyers see no price
                          and cannot buy it until you set a price in the EGP field on this row.
                        </p>
                      )}
                      {/* Final exam config (v3 Phase 3) — question count
                          (blank = the whole available bank) + pass mark. */}
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                        <span className="font-bold text-[#0F2640]">Final exam:</span>
                        <label className="flex items-center gap-1 font-bold text-[#0F2640]">
                          <span>Questions</span>
                          <input
                            type="number"
                            min={1}
                            placeholder="All"
                            defaultValue={course.exam_question_count ?? ""}
                            key={`${course.id}-exam-count-${course.exam_question_count ?? "all"}`}
                            onBlur={(e) => {
                              const raw = e.target.value.trim();
                              const next = raw === "" ? null : Number(raw);
                              const current = course.exam_question_count ?? null;
                              if (next === current) return;
                              if (next !== null && (!Number.isFinite(next) || next < 1)) return;
                              void handleSetExamConfig(course.id, {
                                exam_question_count: next === null ? null : Math.round(next),
                              });
                            }}
                            className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                            title="How many questions the final exam draws from all lessons in this module — leave blank to use the whole available bank"
                          />
                        </label>
                        <label className="flex items-center gap-1 font-bold text-[#0F2640]">
                          <span>Pass %</span>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            defaultValue={course.exam_pass_pct ?? 75}
                            key={`${course.id}-exam-pass-${course.exam_pass_pct ?? 75}`}
                            onBlur={(e) => {
                              const next = Math.round(Number(e.target.value));
                              const current = course.exam_pass_pct ?? 75;
                              if (!Number.isFinite(next) || next === current) return;
                              void handleSetExamConfig(course.id, {
                                exam_pass_pct: Math.min(100, Math.max(1, next)),
                              });
                            }}
                            className="h-8 w-16 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                            title="Pass mark for the final exam (default 75%)"
                          />
                        </label>
                        <a
                          href={`/admin/exams?moduleId=${course.id}`}
                          className="text-xs font-semibold text-[#0284C7] hover:underline"
                        >
                          View exam attempts →
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* §14 — the module builder is the one place to
                          build a module from scratch. */}
                      <a
                        href={`/admin/modules/${course.id}`}
                        className="lb-btn-gold h-8 px-3 text-xs inline-flex items-center gap-1"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Build</span>
                      </a>
                      <a
                        href={`/modules/${course.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline px-1.5"
                      >
                        <span>Preview</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {/* Module price — set it here at publish time (v3 §3.1). */}
                      <label className="flex items-center gap-1 text-xs font-bold text-[#0F2640]">
                        <span>EGP</span>
                        <input
                          type="number"
                          min={0}
                          defaultValue={course.price_egp}
                          key={`${course.id}-${course.price_egp}`}
                          onBlur={(e) => {
                            const next = Number(e.target.value);
                            if (Number.isFinite(next) && next !== course.price_egp) {
                              void handleSetPrice(course.id, next);
                            }
                          }}
                          className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                          title="Module price in EGP — 0 means no price set yet (not buyable)"
                        />
                      </label>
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
                      {/* v3 §12 — free access for this whole module. */}
                      <select
                        value={course.access_level ?? "paid"}
                        onChange={(e) =>
                          handleSetAccessLevel(course.id, e.target.value as AccessLevel)
                        }
                        title={t.access.label}
                        className="h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                      >
                        <option value="paid">{t.access.paid}</option>
                        <option value="video_only">{t.access.videoOnly}</option>
                        <option value="full">{t.access.fullyFree}</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleDelete(course.id)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Delete module"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Subjects inside this module */}
                  <div className="pl-4 border-l-2 border-[#E8D5B7] space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#5A6B7C] pt-1">
                      Subjects ({courseMods.length})
                    </p>
                    {courseMods.map((mod, idx) => {
                      const modLessons = lessons.filter((l) => l.module_id === mod.id);
                      const isEditing = editingSubject?.id === mod.id;
                      return (
                        <div
                          key={mod.id}
                          className="flex items-center justify-between gap-2 text-xs text-[#5A6B7C] py-1"
                        >
                          {isEditing && editingSubject ? (
                            <span className="flex flex-wrap items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingSubject.title_en}
                                onChange={(e) =>
                                  setEditingSubject({ ...editingSubject, title_en: e.target.value })
                                }
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs text-[#0F2640] font-bold"
                              />
                              <input
                                type="text"
                                dir="rtl"
                                placeholder="العنوان بالعربية"
                                value={editingSubject.title_ar}
                                onChange={(e) =>
                                  setEditingSubject({ ...editingSubject, title_ar: e.target.value })
                                }
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
                              />
                              <button
                                type="button"
                                onClick={handleRenameSubject}
                                className="h-8 px-3 rounded-lg bg-[#0F2640] text-xs font-bold text-white cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSubject(null)}
                                className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                              {/* v3 §12 — free access for this whole subject. */}
                              <select
                                value={editingSubject.access_level}
                                onChange={(e) =>
                                  setEditingSubject({
                                    ...editingSubject,
                                    access_level: e.target.value as AccessLevel,
                                  })
                                }
                                title={t.access.label}
                                className="h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                              >
                                <option value="paid">{t.access.paid}</option>
                                <option value="video_only">{t.access.videoOnly}</option>
                                <option value="full">{t.access.fullyFree}</option>
                              </select>
                            </span>
                          ) : (
                            <span>
                              {mod.title_en} ({modLessons.length} lessons)
                              {mod.access_level === "full" && (
                                <span className="ml-1.5 rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-bold text-[#047857]">
                                  {t.access.freeBadge}
                                </span>
                              )}
                              {mod.access_level === "video_only" && (
                                <span className="ml-1.5 rounded-full bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-bold text-[#0369A1]">
                                  {t.access.videoOnlyBadge}
                                </span>
                              )}
                            </span>
                          )}
                          {!isEditing && (
                            <span className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingSubject({
                                    id: mod.id,
                                    title_en: mod.title_en,
                                    title_ar: mod.title_ar ?? "",
                                    access_level: mod.access_level ?? "paid",
                                  })
                                }
                                className="p-1 hover:text-[#0F2640] cursor-pointer"
                                title="Rename subject"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubject(mod)}
                                className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                                title="Delete subject"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              {courseMods.length > 1 && (
                                <>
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
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {/* Add a subject to this module */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="New subject title (English)"
                        value={newSubjectTitle[course.id] ?? ""}
                        onChange={(e) =>
                          setNewSubjectTitle((prev) => ({ ...prev, [course.id]: e.target.value }))
                        }
                        className="h-8 rounded-lg border border-slate-200 px-2 text-xs w-56"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="العنوان بالعربية (اختياري)"
                        value={newSubjectTitleAr[course.id] ?? ""}
                        onChange={(e) =>
                          setNewSubjectTitleAr((prev) => ({ ...prev, [course.id]: e.target.value }))
                        }
                        className="h-8 rounded-lg border border-slate-200 px-2 text-xs w-44"
                      />
                      {/* v3 §12 — free access for the new subject. */}
                      <select
                        value={newSubjectAccess[course.id] ?? "paid"}
                        onChange={(e) =>
                          setNewSubjectAccess((prev) => ({
                            ...prev,
                            [course.id]: e.target.value as AccessLevel,
                          }))
                        }
                        title={t.access.label}
                        className="h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                      >
                        <option value="paid">{t.access.paid}</option>
                        <option value="video_only">{t.access.videoOnly}</option>
                        <option value="full">{t.access.fullyFree}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleCreateSubject(course.id)}
                        disabled={!(newSubjectTitle[course.id] ?? "").trim()}
                        className="h-8 px-3 rounded-lg bg-[#F5F0E8] border border-[#E8D5B7] text-xs font-bold text-[#0F2640] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add subject</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
