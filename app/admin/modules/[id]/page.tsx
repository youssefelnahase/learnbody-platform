"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import type { AccessLevel, ContentStatus, Course, Lesson, Module } from "@/lib/types";
import { useI18n } from "@/components/I18nProvider";
import {
  AdminAccessBadge,
  AdminBreadcrumbs,
  AdminEmptyState,
  AdminStatusBadge,
} from "@/components/AdminUI";
import {
  buildModuleChecklist,
  lessonCompleteness,
  type ChecklistAsset,
} from "@/lib/module-checklist";

/**
 * §14 — Module builder: THE single place to build a complete module
 * from scratch, in order:
 *   (a) Module basics (titles, descriptions, thumbnail, price, access,
 *       status, final-exam config).
 *   (b) Subjects (add / rename / reorder / delete, access per subject),
 *       each showing its lessons inline.
 *   (c) Lessons inside each subject (quick-add shell, completeness
 *       indicators, edit in the full lesson editor, reorder, delete).
 *   (d) Questions bank per lesson (count vs the 10–20 target, link to
 *       the bank editor).
 *   (e) Publish checklist (what is missing before go-live) + Publish.
 *
 * All data flows through the existing admin API routes
 * (/api/admin/courses, /api/admin/lessons, /api/admin/media) — no
 * parallel APIs. No browser Supabase client anywhere.
 */
interface BuilderData {
  course: Course;
  modules: Module[];
  lessons: Lesson[];
  questionCounts: Record<string, number>;
  flashcardCounts: Record<string, number>;
  assetPresence: Record<string, ChecklistAsset>;
}

export default function AdminModuleBuilderPage() {
  const params = useParams();
  const moduleId = String(params.id ?? "");
  const { t } = useI18n();

  const [data, setData] = useState<BuilderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);

  // (a) Module basics form.
  const [basics, setBasics] = useState({
    title_en: "",
    title_ar: "",
    description_en: "",
    description_ar: "",
    thumbnail_key: "",
    price_egp: 0,
    access_level: "paid" as AccessLevel,
    status: "draft" as ContentStatus,
    exam_question_count: "",
    exam_pass_pct: 75,
  });

  // (b) New-subject drafts, keyed by module id (only one module here,
  // but the shape matches the modules list page).
  const [newSubjectTitle, setNewSubjectTitle] = useState("");
  const [newSubjectTitleAr, setNewSubjectTitleAr] = useState("");
  const [newSubjectAccess, setNewSubjectAccess] = useState<AccessLevel>("paid");
  const [editingSubject, setEditingSubject] = useState<{
    id: string;
    title_en: string;
    title_ar: string;
    access_level: AccessLevel;
  } | null>(null);

  // (c) Quick-add lesson drafts, keyed by subject id.
  const [newLessonTitle, setNewLessonTitle] = useState<Record<string, string>>({});
  const [newLessonSlug, setNewLessonSlug] = useState<Record<string, string>>({});

  // (e) Publish checklist — recomputed from the loaded data (null until
  // the module loads). Hoisted above the handlers so handlePublish can
  // read it.
  const checklist = data
    ? buildModuleChecklist({
        module: data.course,
        subjects: data.modules,
        lessons: data.lessons,
        questionCounts: data.questionCounts,
        flashcardCounts: data.flashcardCounts,
        assetPresence: data.assetPresence,
      })
    : null;

  const load = async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/admin/courses?id=${encodeURIComponent(moduleId)}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setError(e.error || "Module not found");
      setLoading(false);
      return;
    }
    const d = (await res.json()) as BuilderData;
    setData(d);
    setBasics({
      title_en: d.course.title_en ?? "",
      title_ar: d.course.title_ar ?? "",
      description_en: d.course.description_en ?? "",
      description_ar: d.course.description_ar ?? "",
      thumbnail_key: d.course.thumbnail_key ?? "",
      price_egp: d.course.price_egp ?? 0,
      access_level: d.course.access_level ?? "paid",
      status: d.course.status,
      exam_question_count:
        d.course.exam_question_count === null || d.course.exam_question_count === undefined
          ? ""
          : String(d.course.exam_question_count),
      exam_pass_pct: d.course.exam_pass_pct ?? 75,
    });
    setLoading(false);
  };

  useEffect(() => {
    if (moduleId) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId]);

  const patchModule = async (patch: Record<string, unknown>, okMsg: string) => {
    setSaving(true);
    setMsg(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: moduleId, ...patch }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    setSaving(false);
    if (!res.ok) {
      setMsg(d.error || "Save failed");
      return false;
    }
    setMsg(okMsg);
    await load();
    return true;
  };

  const handleSaveBasics = async (e: React.FormEvent) => {
    e.preventDefault();
    const countRaw = basics.exam_question_count.trim();
    await patchModule(
      {
        title_en: basics.title_en.trim(),
        title_ar: basics.title_ar.trim() || null,
        description_en: basics.description_en.trim(),
        description_ar: basics.description_ar.trim() || null,
        thumbnail_key: basics.thumbnail_key.trim() || null,
        price_egp: Math.max(0, Math.round(Number(basics.price_egp) || 0)),
        access_level: basics.access_level,
        status: basics.status,
        exam_question_count: countRaw === "" ? null : Math.max(1, Math.round(Number(countRaw) || 0)),
        exam_pass_pct: Math.min(100, Math.max(1, Math.round(Number(basics.exam_pass_pct) || 75))),
      },
      "Module basics saved."
    );
  };

  const handleThumbUpload = async (file: File | undefined) => {
    if (!file || !data) return;
    setUploadingThumb(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("fileType", "image");
    fd.append("lessonSlug", data.course.slug || "module");
    const res = await fetch("/api/admin/media", { method: "POST", body: fd });
    const d = (await res.json().catch(() => ({}))) as { media?: { r2_key?: string }; error?: string };
    setUploadingThumb(false);
    if (res.ok && d.media?.r2_key) {
      setBasics((b) => ({ ...b, thumbnail_key: d.media!.r2_key! }));
      setMsg(`Thumbnail uploaded to R2 — save the module basics to keep it.`);
    } else {
      setMsg(d.error || "Thumbnail upload failed");
    }
  };

  const handleCreateSubject = async () => {
    const titleEn = newSubjectTitle.trim();
    if (!titleEn) return;
    setMsg(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_subject",
        courseId: moduleId,
        title_en: titleEn,
        title_ar: newSubjectTitleAr.trim() || null,
        access_level: newSubjectAccess,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setMsg(d.error || "Failed to create subject");
      return;
    }
    setNewSubjectTitle("");
    setNewSubjectTitleAr("");
    setNewSubjectAccess("paid");
    setMsg(`Subject "${titleEn}" created.`);
    await load();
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
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setMsg(d.error || "Failed to rename subject");
      return;
    }
    setEditingSubject(null);
    setMsg("Subject renamed.");
    await load();
  };

  const handleDeleteSubject = async (subject: Module, lessonCount: number) => {
    if (
      !confirm(
        `Delete subject "${subject.title_en}"?` +
          (lessonCount > 0
            ? ` It has ${lessonCount} lesson(s) — delete or move those lessons first.`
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
    setMsg("Subject deleted.");
    await load();
  };

  const handleMoveSubject = async (subjectId: string, dir: -1 | 1) => {
    if (!data) return;
    const ordered = [...data.modules].sort((a, b) => a.sort_order - b.sort_order);
    const idx = ordered.findIndex((m) => m.id === subjectId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ordered.length) return;
    const copy = [...ordered];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reorder_subjects",
        courseId: moduleId,
        moduleIds: copy.map((m) => m.id),
      }),
    });
    await load();
  };

  const handleQuickAddLesson = async (subjectId: string) => {
    const title = (newLessonTitle[subjectId] ?? "").trim();
    const slug = (newLessonSlug[subjectId] ?? "").trim().toLowerCase();
    if (!title || !slug) return;
    setMsg(null);
    const res = await fetch("/api/admin/lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module_id: subjectId,
        slug,
        title_en: title,
        status: "draft",
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setMsg(d.error || "Failed to create lesson");
      return;
    }
    setNewLessonTitle((p) => ({ ...p, [subjectId]: "" }));
    setNewLessonSlug((p) => ({ ...p, [subjectId]: "" }));
    setMsg(`Lesson "${title}" created as a draft — open it to add video, summary and questions.`);
    await load();
  };

  const handleMoveLesson = async (lessonId: string, subjectId: string, dir: -1 | 1) => {
    if (!data) return;
    const ordered = data.lessons
      .filter((l) => l.module_id === subjectId)
      .sort((a, b) => a.sort_order - b.sort_order);
    const idx = ordered.findIndex((l) => l.id === lessonId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ordered.length) return;
    const copy = [...ordered];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reorder_lessons",
        moduleId: subjectId,
        lessonIds: copy.map((l) => l.id),
      }),
    });
    await load();
  };

  const handleDeleteLesson = async (lesson: Lesson) => {
    if (!confirm(`Delete lesson "${lesson.title_en}"? Its questions and flashcards go with it.`)) {
      return;
    }
    await fetch(`/api/admin/lessons?id=${lesson.id}`, { method: "DELETE" });
    setMsg("Lesson deleted.");
    await load();
  };

  const handlePublish = async () => {
    if (!data || !checklist) return;
    if (checklist.blockingCount > 0) {
      const ok = confirm(
        `This module is not ready yet — ${checklist.blockingCount} blocker(s) are still open ` +
          `(${checklist.totalCount - checklist.doneCount} item(s) missing in total). ` +
          `Publish it anyway? You can unpublish it again at any time.`
      );
      if (!ok) return;
    }
    await patchModule({ status: "published" }, "Module published — it is now live on the public site.");
  };

  if (loading) {
    return <p className="text-sm text-[#5A6B7C]">Loading module builder…</p>;
  }
  if (error || !data) {
    return (
      <AdminEmptyState
        title="Module not found"
        hint={error ?? "This module does not exist."}
        action={
          <a href="/admin/courses" className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center">
            Back to Modules
          </a>
        }
      />
    );
  }

  const { course, modules } = data;
  if (!checklist) {
    return <p className="text-sm text-[#5A6B7C]">Loading module builder…</p>;
  }
  const publishedLessons = data.lessons.filter((l) => l.status === "published").length;

  return (
    <div className="space-y-6">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Modules", href: "/admin/courses" },
          { label: course.title_en },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#0F2640] flex items-center gap-2 flex-wrap">
            <Wrench className="h-5 w-5 text-[#C9A84C]" />
            {course.title_en}
            <AdminStatusBadge status={course.status} />
            <AdminAccessBadge level={course.access_level ?? "paid"} />
          </h1>
          <p className="text-xs text-[#5A6B7C] mt-1 font-latin">
            {course.slug} • {modules.length} subject(s) • {data.lessons.length} lesson(s) •{" "}
            {publishedLessons} published •{" "}
            {course.price_egp > 0 ? `EGP ${course.price_egp}` : "No price set yet"}
          </p>
        </div>
        <a
          href={`/modules/${course.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline"
        >
          Preview public page <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {msg && (
        <div className="rounded-xl bg-[#10B981]/15 px-4 py-2.5 text-xs font-semibold text-[#047857]">
          {msg}
        </div>
      )}

      {/* (e) Publish checklist — first, so the builder always shows what is missing. */}
      <section className="lb-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F2640]">
            Publish checklist — {checklist.doneCount}/{checklist.totalCount} ready
          </h2>
          <div className="flex items-center gap-2">
            <div
              className="h-2 w-40 rounded-full bg-slate-200 overflow-hidden"
              title={`${checklist.doneCount} of ${checklist.totalCount} items ready`}
            >
              <div
                className={`h-full ${checklist.ready ? "bg-[#10B981]" : "bg-[#C9A84C]"}`}
                style={{ width: `${Math.round((checklist.doneCount / checklist.totalCount) * 100)}%` }}
              />
            </div>
            {course.status !== "published" ? (
              <button
                type="button"
                disabled={saving}
                onClick={handlePublish}
                className="lb-btn-gold h-9 px-4 text-xs cursor-pointer disabled:opacity-60"
              >
                Publish module
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void patchModule({ status: "draft" }, "Module unpublished — it is hidden from the public site.")}
                className="h-9 px-4 rounded-xl border border-slate-300 text-xs font-bold text-[#5A6B7C] cursor-pointer disabled:opacity-60"
              >
                Unpublish
              </button>
            )}
          </div>
        </div>
        <ul className="space-y-1.5">
          {checklist.items.map((item) => (
            <li key={item.id} className="flex items-start gap-2 text-sm">
              <CheckCircle2
                className={`h-4 w-4 mt-0.5 shrink-0 ${
                  item.done ? "text-[#10B981]" : item.severity === "blocker" ? "text-red-500" : "text-amber-500"
                }`}
              />
              <span className={item.done ? "text-[#5A6B7C]" : "font-semibold text-[#0F2640]"}>
                {item.label}
                {item.detail && !item.done && (
                  <span className="block text-xs font-normal text-[#5A6B7C]">{item.detail}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        {!checklist.ready && (
          <p className="text-xs text-[#5A6B7C]">
            Publishing with open items is allowed — the checklist warns, it never blocks. You decide.
          </p>
        )}
      </section>

      {/* (a) Module basics */}
      <form onSubmit={handleSaveBasics} className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">Module basics</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Title (English)</span>
            <input
              type="text"
              required
              value={basics.title_en}
              onChange={(e) => setBasics({ ...basics, title_en: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Title (Arabic)</span>
            <input
              type="text"
              dir="rtl"
              value={basics.title_ar}
              onChange={(e) => setBasics({ ...basics, title_ar: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Slug (URL — cannot be changed here)</span>
            <input
              type="text"
              value={course.slug}
              readOnly
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-normal text-[#5A6B7C]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Status</span>
            <select
              value={basics.status}
              onChange={(e) => setBasics({ ...basics, status: e.target.value as ContentStatus })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            >
              <option value="draft">Draft</option>
              <option value="in_review">In Review</option>
              <option value="coming_soon">Coming Soon</option>
              <option value="published">Published</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Price (EGP) — 0 = no price set yet, not buyable</span>
            <input
              type="number"
              min={0}
              value={basics.price_egp}
              onChange={(e) => setBasics({ ...basics, price_egp: Number(e.target.value) })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>{t.access.label}</span>
            <select
              value={basics.access_level}
              onChange={(e) => setBasics({ ...basics, access_level: e.target.value as AccessLevel })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            >
              <option value="paid">{t.access.paid}</option>
              <option value="video_only">{t.access.videoOnly}</option>
              <option value="full">{t.access.fullyFree}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Final exam — questions (blank = whole bank)</span>
            <input
              type="number"
              min={1}
              placeholder="All"
              value={basics.exam_question_count}
              onChange={(e) => setBasics({ ...basics, exam_question_count: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Final exam — pass % (default 75)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={basics.exam_pass_pct}
              onChange={(e) => setBasics({ ...basics, exam_pass_pct: Number(e.target.value) })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal"
            />
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Description (English)</span>
            <textarea
              rows={3}
              value={basics.description_en}
              onChange={(e) => setBasics({ ...basics, description_en: e.target.value })}
              className="rounded-xl border border-slate-200 p-3 text-sm font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640]">
            <span>Description (Arabic)</span>
            <textarea
              rows={3}
              dir="rtl"
              value={basics.description_ar}
              onChange={(e) => setBasics({ ...basics, description_ar: e.target.value })}
              className="rounded-xl border border-slate-200 p-3 text-sm font-normal"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex flex-col gap-1 text-xs font-bold text-[#0F2640] flex-1 min-w-56">
            <span>Thumbnail (R2 key)</span>
            <input
              type="text"
              value={basics.thumbnail_key}
              onChange={(e) => setBasics({ ...basics, thumbnail_key: e.target.value })}
              placeholder="e.g. lessons/cns/1234-thumb.png — or upload one"
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-normal font-latin"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B3A5C] px-3 py-2 text-[11px] font-bold text-white cursor-pointer hover:bg-[#0F2640] mt-5">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploadingThumb ? "Uploading…" : "Upload thumbnail"}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleThumbUpload(e.target.files?.[0])}
            />
          </label>
        </div>
        <p className="text-xs text-[#5A6B7C]">
          Unreleased modules show no price and a darkened “قيد التجهيز” thumbnail until you set a
          price and publish them.
        </p>
        <button type="submit" disabled={saving} className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-60">
          {saving ? "Saving…" : "Save module basics"}
        </button>
      </form>

      {/* (b) Subjects + (c) lessons inside each subject */}
      <section className="space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">
          Subjects &amp; lessons ({modules.length} subject(s), {data.lessons.length} lesson(s))
        </h2>
        {modules.length === 0 && (
          <AdminEmptyState
            title="No subjects yet"
            hint="Add the first subject (e.g. Physiology) — lessons live inside subjects."
          />
        )}
        {modules
          .slice()
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((subject, sIdx) => {
            const subjectLessons = data.lessons
              .filter((l) => l.module_id === subject.id)
              .sort((a, b) => a.sort_order - b.sort_order);
            const isEditing = editingSubject?.id === subject.id;
            return (
              <div key={subject.id} className="lb-card p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isEditing && editingSubject ? (
                    <span className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editingSubject.title_en}
                        onChange={(e) => setEditingSubject({ ...editingSubject, title_en: e.target.value })}
                        className="h-9 rounded-lg border border-slate-200 px-2 text-sm font-bold text-[#0F2640]"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="العنوان بالعربية"
                        value={editingSubject.title_ar}
                        onChange={(e) => setEditingSubject({ ...editingSubject, title_ar: e.target.value })}
                        className="h-9 rounded-lg border border-slate-200 px-2 text-sm"
                      />
                      <select
                        value={editingSubject.access_level}
                        onChange={(e) =>
                          setEditingSubject({ ...editingSubject, access_level: e.target.value as AccessLevel })
                        }
                        className="h-9 rounded-lg border border-slate-200 px-2 text-xs font-bold text-[#0F2640]"
                      >
                        <option value="paid">{t.access.paid}</option>
                        <option value="video_only">{t.access.videoOnly}</option>
                        <option value="full">{t.access.fullyFree}</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleRenameSubject}
                        className="h-9 px-3 rounded-lg bg-[#0F2640] text-xs font-bold text-white cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSubject(null)}
                        className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#0F2640]">
                        {sIdx + 1}. {subject.title_en}
                      </span>
                      <AdminAccessBadge level={subject.access_level ?? "paid"} />
                      <span className="text-xs text-[#5A6B7C]">
                        {subjectLessons.length} lesson(s)
                      </span>
                    </span>
                  )}
                  {!isEditing && (
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingSubject({
                            id: subject.id,
                            title_en: subject.title_en,
                            title_ar: subject.title_ar ?? "",
                            access_level: subject.access_level ?? "paid",
                          })
                        }
                        className="p-1.5 hover:text-[#0F2640] cursor-pointer"
                        title="Rename subject"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubject(subject, subjectLessons.length)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Delete subject"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      {modules.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMoveSubject(subject.id, -1)}
                            className="p-1.5 hover:text-[#0F2640] cursor-pointer"
                            title="Move subject up"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSubject(subject.id, 1)}
                            className="p-1.5 hover:text-[#0F2640] cursor-pointer"
                            title="Move subject down"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* (c)+(d) Lessons inside this subject */}
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {subjectLessons.length === 0 && (
                    <p className="py-3 text-xs text-[#5A6B7C]">
                      No lessons in this subject yet — add the first one below.
                    </p>
                  )}
                  {subjectLessons.map((lesson, lIdx) => {
                    const c = lessonCompleteness(
                      lesson,
                      data.questionCounts[lesson.id] ?? 0,
                      data.flashcardCounts[lesson.id] ?? 0,
                      data.assetPresence[lesson.id]
                    );
                    return (
                      <div key={lesson.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F2640] truncate">
                            {lIdx + 1}. {lesson.title_en}{" "}
                            <span className="text-xs font-normal text-[#5A6B7C]">({lesson.slug})</span>
                          </p>
                          <p className="flex flex-wrap items-center gap-1.5 mt-1">
                            <AdminStatusBadge status={lesson.status} />
                            <AdminAccessBadge level={lesson.access_level ?? "paid"} />
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                c.hasVideo ? "bg-[#10B981]/15 text-[#047857]" : "bg-red-50 text-red-700"
                              }`}
                            >
                              {c.hasVideo ? "Video ✓" : "No video"}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                c.hasSummary ? "bg-[#10B981]/15 text-[#047857]" : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {c.hasSummary ? "Summary ✓" : "No summary"}
                            </span>
                            <a
                              href={`/admin/lessons?edit=${lesson.id}&return=/admin/modules/${moduleId}`}
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold hover:underline ${
                                c.questionsOk ? "bg-[#10B981]/15 text-[#047857]" : "bg-amber-100 text-amber-800"
                              }`}
                              title="Open the question bank editor"
                            >
                              Questions {c.questionCount} / 10–20
                            </a>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                c.flashcardsOk ? "bg-[#10B981]/15 text-[#047857]" : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              Flashcards {c.flashcardCount} / 6
                            </span>
                            {c.reviewed && (
                              <span className="rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[11px] font-bold text-[#047857]">
                                Medically reviewed
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={`/admin/lessons?edit=${lesson.id}&return=/admin/modules/${moduleId}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F2640] hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteLesson(lesson)}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Delete lesson"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          {subjectLessons.length > 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleMoveLesson(lesson.id, subject.id, -1)}
                                className="p-1.5 hover:text-[#0F2640] cursor-pointer"
                                title="Move lesson up"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveLesson(lesson.id, subject.id, 1)}
                                className="p-1.5 hover:text-[#0F2640] cursor-pointer"
                                title="Move lesson down"
                              >
                                <ArrowDown className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick-add a lesson shell in this subject */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <input
                    type="text"
                    placeholder="New lesson title (English)"
                    value={newLessonTitle[subject.id] ?? ""}
                    onChange={(e) =>
                      setNewLessonTitle((p) => ({ ...p, [subject.id]: e.target.value }))
                    }
                    className="h-9 rounded-lg border border-slate-200 px-2 text-xs w-56"
                  />
                  <input
                    type="text"
                    placeholder="slug (e.g. sensation)"
                    value={newLessonSlug[subject.id] ?? ""}
                    onChange={(e) =>
                      setNewLessonSlug((p) => ({ ...p, [subject.id]: e.target.value }))
                    }
                    className="h-9 rounded-lg border border-slate-200 px-2 text-xs w-44 font-latin"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickAddLesson(subject.id)}
                    disabled={!(newLessonTitle[subject.id] ?? "").trim() || !(newLessonSlug[subject.id] ?? "").trim()}
                    className="h-9 px-3 rounded-lg bg-[#F5F0E8] border border-[#E8D5B7] text-xs font-bold text-[#0F2640] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add lesson (draft)
                  </button>
                  <span className="text-[11px] text-[#5A6B7C]">
                    Creates a draft shell — open Edit to add video, summary and questions.
                  </span>
                </div>
              </div>
            );
          })}

        {/* Add a subject to this module */}
        <div className="lb-card p-6">
          <h3 className="text-sm font-bold text-[#0F2640] mb-3">Add a subject</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Subject title (English, e.g. Physiology)"
              value={newSubjectTitle}
              onChange={(e) => setNewSubjectTitle(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm w-64"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="العنوان بالعربية (اختياري)"
              value={newSubjectTitleAr}
              onChange={(e) => setNewSubjectTitleAr(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm w-48"
            />
            <select
              value={newSubjectAccess}
              onChange={(e) => setNewSubjectAccess(e.target.value as AccessLevel)}
              title={t.access.label}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F2640]"
            >
              <option value="paid">{t.access.paid}</option>
              <option value="video_only">{t.access.videoOnly}</option>
              <option value="full">{t.access.fullyFree}</option>
            </select>
            <button
              type="button"
              onClick={handleCreateSubject}
              disabled={!newSubjectTitle.trim()}
              className="lb-btn-gold h-10 px-4 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add subject
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
