"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronDown, ChevronRight, Edit3, Plus, Upload } from "lucide-react";
import type { AccessLevel, ContentStatus, Lesson } from "@/lib/types";
import { effectiveStatus } from "@/lib/content-status";
import { resolveFreeSource, resolveLessonAccess } from "@/lib/access";
import { useI18n } from "@/components/I18nProvider";
import { AdminAccessBadge, AdminEmptyState, AdminStatusBadge } from "@/components/AdminUI";
import { lessonCompleteness } from "@/lib/module-checklist";

interface ModuleItem {
  id: string;
  course_id: string;
  title_en: string;
  access_level?: AccessLevel;
}

interface CourseItem {
  id: string;
  slug: string;
  title_en: string;
  category: string;
  status: ContentStatus;
  access_level?: AccessLevel;
}

interface McqInput {
  question_en: string;
  question_ar: string;
  options_en: [string, string, string, string];
  options_ar: [string, string, string, string];
  correct_index: number;
  explanation_en: string;
  explanation_ar: string;
  is_free_preview: boolean;
}

interface FlashcardInput {
  front_en: string;
  front_ar: string;
  back_en: string;
  back_ar: string;
  is_free_preview: boolean;
}

const emptyMcq = (idx: number): McqInput => ({
  question_en: "",
  question_ar: "",
  options_en: ["", "", "", ""],
  options_ar: ["", "", "", ""],
  correct_index: 0,
  explanation_en: "",
  explanation_ar: "",
  is_free_preview: idx === 0,
});

const emptyFlashcard = (idx: number): FlashcardInput => ({
  front_en: "",
  front_ar: "",
  back_en: "",
  back_ar: "",
  is_free_preview: idx === 0,
});

export function AdminLessonsContent() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const qFilter = (searchParams.get("q") || "").toLowerCase();
  const editParam = searchParams.get("edit");
  const newParam = searchParams.get("new");

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  // v3: how many questions each lesson's bank has (target: 10-20 per lesson).
  const [questionCounts, setQuestionCounts] = useState<Record<string, number>>({});
  // §14: flashcards per lesson + summary/PDF presence (completeness chips).
  const [flashcardCounts, setFlashcardCounts] = useState<Record<string, number>>({});
  const [assetPresence, setAssetPresence] = useState<
    Record<string, { hasSummary: boolean; hasPdf: boolean }>
  >({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  // §14 — group filters (module / subject), plus the builder's return link.
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const returnParam = searchParams.get("return") || "";
  const subjectParam = searchParams.get("subject") || "";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const [form, setForm] = useState({
    module_id: "",
    slug: "",
    title_en: "",
    title_ar: "",
    video_duration_sec: 97,
    status: "draft" as ContentStatus,
    // v3 §12 — free-access level for this lesson.
    access_level: "paid" as AccessLevel,
    r2_video_key: "",
    r2_audio_dub_ar_key: "",
    r2_subtitles_en_key: "",
    r2_subtitles_ar_key: "",
    r2_pdf_en_key: "",
    r2_pdf_ar_key: "",
    summary_en: "",
    summary_ar: "",
    summary_points_en_text: "",
    summary_points_ar_text: "",
    transcript_en: "",
    transcript_ar: "",
  });
  const [mcqs, setMcqs] = useState<McqInput[]>(() => [emptyMcq(0)]);
  const [cards, setCards] = useState<FlashcardInput[]>(() =>
    Array.from({ length: 6 }, (_, i) => emptyFlashcard(i))
  );
  // v3 Phase 2 — bulk-add textarea (pasted bank parsed server-side).
  const [bulkText, setBulkText] = useState("");
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadList = async () => {
    const res = await fetch("/api/admin/lessons");
    if (res.ok) {
      const data = (await res.json()) as {
        lessons?: Lesson[];
        modules?: ModuleItem[];
        courses?: CourseItem[];
        questionCounts?: Record<string, number>;
        flashcardCounts?: Record<string, number>;
        assetPresence?: Record<string, { hasSummary: boolean; hasPdf: boolean }>;
      };
      setLessons(data.lessons ?? []);
      setModules(data.modules ?? []);
      setCourses(data.courses ?? []);
      setQuestionCounts(data.questionCounts ?? {});
      setFlashcardCounts(data.flashcardCounts ?? {});
      setAssetPresence(data.assetPresence ?? {});
      if (!form.module_id && data.modules?.[0]?.id) {
        // §14 — the module builder links here with ?subject=<subject id>
        // to pre-select the subject for a new lesson.
        const preselect =
          subjectParam && data.modules.some((m) => m.id === subjectParam)
            ? subjectParam
            : data.modules[0].id;
        setForm((f) => ({ ...f, module_id: preselect }));
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadList();
  }, []);

  const openEditor = async (lessonId: string | null) => {
    setStatusMsg(null);
    if (!lessonId) {
      setEditingId(null);
      setForm({
        // §14 — pre-select the builder's subject (?subject=) when present.
        module_id:
          subjectParam && modules.some((m) => m.id === subjectParam)
            ? subjectParam
            : (modules[0]?.id ?? ""),
        slug: "",
        title_en: "",
        title_ar: "",
        video_duration_sec: 60,
        status: "draft",
        access_level: "paid",
        r2_video_key: "",
        r2_audio_dub_ar_key: "",
        r2_subtitles_en_key: "",
        r2_subtitles_ar_key: "",
        r2_pdf_en_key: "",
        r2_pdf_ar_key: "",
        summary_en: "",
        summary_ar: "",
        summary_points_en_text: "",
        summary_points_ar_text: "",
        transcript_en: "",
        transcript_ar: "",
      });
      setMcqs([emptyMcq(0)]);
      setCards(Array.from({ length: 6 }, (_, i) => emptyFlashcard(i)));
      setBulkText("");
      setBulkMsg(null);
      setEditorOpen(true);
      return;
    }

    const res = await fetch(`/api/admin/lessons?id=${lessonId}`);
    if (res.ok) {
      const data = (await res.json()) as {
        lesson: any;
        assets: any;
        questions?: any[];
        flashcards?: any[];
      };
      const l = data.lesson;
      const a = data.assets;
      setEditingId(lessonId);
      setForm({
        module_id: l.module_id,
        slug: l.slug,
        title_en: l.title_en,
        title_ar: l.title_ar ?? "",
        video_duration_sec: l.video_duration_sec ?? 60,
        status: l.status,
        access_level:
          (l.access_level as AccessLevel | undefined) ??
          (l.is_video_free ? "video_only" : "paid"),
        r2_video_key: l.r2_video_key ?? "",
        r2_audio_dub_ar_key: l.r2_audio_dub_ar_key ?? "",
        r2_subtitles_en_key: l.r2_subtitles_en_key ?? "",
        r2_subtitles_ar_key: l.r2_subtitles_ar_key ?? "",
        r2_pdf_en_key: a?.r2_pdf_en_key ?? "",
        r2_pdf_ar_key: a?.r2_pdf_ar_key ?? "",
        summary_en: a?.summary_en ?? "",
        summary_ar: a?.summary_ar ?? "",
        summary_points_en_text: (a?.summary_points_en ?? []).join("\n"),
        summary_points_ar_text: (a?.summary_points_ar ?? []).join("\n"),
        transcript_en: l.transcript_en ?? "",
        transcript_ar: l.transcript_ar ?? "",
      });

      const loadedQs = (data.questions ?? []).map((q: any, i: number) => ({
        question_en: q.question_en ?? "",
        question_ar: q.question_ar ?? "",
        options_en: (q.options_en?.length === 4 ? q.options_en : ["", "", "", ""]) as [string, string, string, string],
        options_ar: (q.options_ar?.length === 4 ? q.options_ar : ["", "", "", ""]) as [string, string, string, string],
        correct_index: q.correct_index ?? 0,
        explanation_en: q.explanation_en ?? "",
        explanation_ar: q.explanation_ar ?? "",
        is_free_preview: Boolean(q.is_free_preview ?? i === 0),
      }));
      // No 5-question limit (v3 Phase 2): load exactly what the bank
      // has — an empty bank starts with one blank row.
      if (loadedQs.length === 0) loadedQs.push(emptyMcq(0));
      setMcqs(loadedQs);

      const loadedCards = (data.flashcards ?? []).map((c: any, i: number) => ({
        front_en: c.front_en ?? "",
        front_ar: c.front_ar ?? "",
        back_en: c.back_en ?? "",
        back_ar: c.back_ar ?? "",
        is_free_preview: Boolean(c.is_free_preview ?? i === 0),
      }));
      while (loadedCards.length < 6) loadedCards.push(emptyFlashcard(loadedCards.length));
      setCards(loadedCards);

      setEditorOpen(true);
    }
  };

  useEffect(() => {
    if (editParam) openEditor(editParam);
    else if (newParam === "1") openEditor(null);
  }, [editParam, newParam]);

  const handleFileUpload = async (
    file: File | undefined,
    fileType: "video" | "audio" | "subtitle" | "pdf",
    targetField: keyof typeof form
  ) => {
    if (!file) return;
    setUploadingField(targetField);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("fileType", fileType);
    fd.append("lessonSlug", form.slug || "lesson");
    if (editingId) fd.append("lessonId", editingId);

    const res = await fetch("/api/admin/media", { method: "POST", body: fd });
    const data = (await res.json()) as { media?: { r2_key?: string }; error?: string };
    setUploadingField(null);

    const r2Key = data.media?.r2_key;
    if (res.ok && r2Key) {
      setForm((prev) => ({ ...prev, [targetField]: r2Key }));
      setStatusMsg(`Uploaded ${file.name} to R2.`);
    } else {
      setStatusMsg(data.error || "Upload failed");
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const validQuestions = mcqs
      .filter((q) => q.question_en.trim().length > 0)
      .map((q) => ({
        ...q,
        question_ar: q.question_ar || null,
        options_ar: q.options_ar.some((x) => x.trim()) ? q.options_ar : null,
        explanation_ar: q.explanation_ar || null,
      }));

    const validCards = cards
      .filter((c) => c.front_en.trim().length > 0 && c.back_en.trim().length > 0)
      .map((c) => ({
        ...c,
        front_ar: c.front_ar || null,
        back_ar: c.back_ar || null,
      }));

    const payload = {
      ...(editingId ? { id: editingId } : {}),
      module_id: form.module_id,
      slug: form.slug,
      title_en: form.title_en,
      title_ar: form.title_ar || null,
      video_duration_sec: Number(form.video_duration_sec) || 60,
      status: form.status,
      access_level: form.access_level,
      r2_video_key: form.r2_video_key || null,
      r2_audio_dub_ar_key: form.r2_audio_dub_ar_key || null,
      r2_subtitles_en_key: form.r2_subtitles_en_key || null,
      r2_subtitles_ar_key: form.r2_subtitles_ar_key || null,
      r2_pdf_en_key: form.r2_pdf_en_key || null,
      r2_pdf_ar_key: form.r2_pdf_ar_key || null,
      summary_en: form.summary_en || null,
      summary_ar: form.summary_ar || null,
      summary_points_en: form.summary_points_en_text
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      summary_points_ar: form.summary_points_ar_text
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      transcript_en: form.transcript_en || null,
      transcript_ar: form.transcript_ar || null,
      questions: validQuestions,
      flashcards: validCards,
    };

    const res = await fetch("/api/admin/lessons", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string; note?: string | null };
    if (!res.ok) {
      setStatusMsg(data.error || "Save failed");
      return;
    }

    // The API clamps a lesson to its module status when needed and explains
    // why via `note` — surface that instead of the generic success text.
    setStatusMsg(data.note || "Lesson saved cleanly.");
    setEditorOpen(false);
    await loadList();
  };

  const handleBulkAdd = async () => {
    if (!editingId) {
      setBulkMsg("Save the lesson first, then bulk-add questions to it.");
      return;
    }
    if (!bulkText.trim()) {
      setBulkMsg("Paste at least one question first.");
      return;
    }
    setBulkBusy(true);
    setBulkMsg(null);
    const res = await fetch("/api/admin/lessons/questions/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId: editingId, text: bulkText }),
    });
    const data = (await res.json()) as {
      inserted?: number;
      error?: string;
      errors?: Array<{ block: number; message: string }>;
    };
    setBulkBusy(false);
    if (!res.ok) {
      const detail = (data.errors ?? [])
        .map((e) => `Block ${e.block}: ${e.message}`)
        .join(" ");
      setBulkMsg(`${data.error ?? "Bulk add failed."} ${detail}`.trim());
      return;
    }
    const skipped =
      (data.errors ?? []).length > 0
        ? ` Skipped ${(data.errors ?? []).length} block(s): ${(data.errors ?? [])
            .map((e) => `Block ${e.block}: ${e.message}`)
            .join(" ")}`
        : "";
    setBulkMsg(`Added ${data.inserted ?? 0} question(s).${skipped}`);
    setBulkText("");
    await openEditor(editingId);
  };

  const handleQuickStatus = async (lessonId: string, quickStatus: ContentStatus) => {
    const res = await fetch("/api/admin/lessons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: lessonId, quickStatus }),
    });
    const data = (await res.json().catch(() => ({}))) as { note?: string | null };
    if (data.note) setStatusMsg(data.note);
    await loadList();
  };

  const moduleCourseMap = new Map(modules.map((m) => [m.id, m.course_id]));
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  // §14 — grouped by Module → Subject, with module / subject / status /
  // search filters.
  const filteredLessons = lessons.filter((l) => {
    if (statusFilter !== "all" && l.status !== statusFilter) return false;
    if (moduleFilter !== "all" && moduleCourseMap.get(l.module_id) !== moduleFilter) return false;
    if (subjectFilter !== "all" && l.module_id !== subjectFilter) return false;
    if (qFilter && !l.title_en.toLowerCase().includes(qFilter) && !l.slug.includes(qFilter)) {
      return false;
    }
    return true;
  });

  // Group the filtered lessons: module (course) -> subject (module row) -> lessons.
  const grouped = courses
    .filter((c) => moduleFilter === "all" || c.id === moduleFilter)
    .map((course) => {
      const courseSubjects = modules
        .filter((m) => m.course_id === course.id)
        .filter((m) => subjectFilter === "all" || m.id === subjectFilter)
        .sort((a, b) => a.title_en.localeCompare(b.title_en));
      const subjects = courseSubjects
        .map((subject) => ({
          subject,
          lessons: filteredLessons
            .filter((l) => l.module_id === subject.id)
            .sort((a, b) => a.title_en.localeCompare(b.title_en)),
        }))
        .filter((g) => g.lessons.length > 0);
      // Lessons whose subject was deleted (orphans) still show under the module.
      const orphanLessons = filteredLessons.filter(
        (l) =>
          moduleCourseMap.get(l.module_id) === course.id &&
          !courseSubjects.some((m) => m.id === l.module_id)
      );
      return { course, subjects, orphanLessons };
    })
    .filter((g) => g.subjects.length > 0 || g.orphanLessons.length > 0);

  // Course of the lesson currently open in the editor (for the status hint).
  const formCourseId = moduleCourseMap.get(form.module_id);
  const formCourse = formCourseId ? courseMap.get(formCourseId) : undefined;
  const formStatusExceedsCourse =
    formCourse !== undefined && effectiveStatus(form.status, formCourse.status) !== form.status;
  // v3 §12 — where this lesson's effective free level comes from, so
  // the admin sees when a 'paid' lesson is free via its subject/module.
  const formSubject = modules.find((m) => m.id === form.module_id);
  const formFreeSource = resolveFreeSource(
    { access_level: form.access_level, is_video_free: false },
    formSubject ?? null,
    formCourse ?? null
  );

  // §14 — one lesson row, reused by every group (subject groups and the
  // orphan group). Kept as a render helper (not a component) so it can
  // close over the page's handlers without remounting.
  const renderLessonRow = (l: Lesson) => {
    const cId = moduleCourseMap.get(l.module_id);
    const course = cId ? courseMap.get(cId) : undefined;
    // The module status is the source of truth: show what the public
    // actually sees (a lesson can never be more visible than its
    // module), and flag when it differs from the lesson's stored status.
    const effective = course ? effectiveStatus(l.status, course.status) : l.status;
    const c = lessonCompleteness(
      l,
      questionCounts[l.id] ?? 0,
      flashcardCounts[l.id] ?? 0,
      assetPresence[l.id]
    );
    const subj = modules.find((m) => m.id === l.module_id);
    const access = resolveLessonAccess(l, subj ?? null, course ?? null, false);
    return (
      <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70 rounded-lg px-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F2640] truncate">
            {l.title_en} <span className="text-xs font-normal text-[#5A6B7C]">({l.slug})</span>
          </p>
          <p className="flex flex-wrap items-center gap-1.5 mt-1">
            <AdminStatusBadge status={effective} />
            {effective !== l.status && (
              <span className="text-[11px] text-[#5A6B7C]">
                Stored: {l.status.replace("_", " ")} — limited by module:{" "}
                {course?.status.replace("_", " ")}
              </span>
            )}
            <AdminAccessBadge level={access.isFullyFree ? "full" : access.isVideoOnlyFree ? "video_only" : "paid"} />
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
              href={`/admin/lessons?edit=${l.id}${returnParam ? `&return=${encodeURIComponent(returnParam)}` : ""}`}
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
            <span className="text-[11px] text-[#5A6B7C] font-latin">{l.video_duration_sec}s</span>
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openEditor(l.id)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F2640] hover:bg-slate-100 cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>
          {effective !== "published" && (
            <button
              type="button"
              onClick={() => handleQuickStatus(l.id, "published")}
              className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1.5 text-xs font-bold text-white hover:brightness-95 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Publish</span>
            </button>
          )}
          {effective === "published" && (
            <button
              type="button"
              onClick={() => handleQuickStatus(l.id, "draft")}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-[#5A6B7C] cursor-pointer"
            >
              Unpublish
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* §14 — back to the module builder when this page was opened from it. */}
      {returnParam && (
        <a
          href={returnParam}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline"
        >
          ← Back to module builder
        </a>
      )}

      {/* §14 — filters: module, subject, status, search (search comes from
          the top bar ?q=). */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setSubjectFilter("all");
            }}
            className="h-9 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F2640]"
            title="Filter by module"
          >
            <option value="all">All modules</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title_en}
              </option>
            ))}
          </select>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="h-9 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F2640]"
            title="Filter by subject"
          >
            <option value="all">All subjects</option>
            {modules
              .filter((m) => moduleFilter === "all" || m.course_id === moduleFilter)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title_en}
                </option>
              ))}
          </select>
          {["all", "published", "in_review", "draft", "coming_soon"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`h-9 px-3.5 rounded-full text-xs font-bold capitalize cursor-pointer ${
                statusFilter === s
                  ? "bg-[#0F2640] text-white"
                  : "bg-white border border-slate-200 text-[#5A6B7C]"
              }`}
            >
              {s.replace("_", " ")}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openEditor(null)}
          className="lb-btn-gold h-10 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Lesson</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-[#10B981]/15 px-4 py-2.5 text-xs font-semibold text-[#047857]">
          {statusMsg}
        </div>
      )}

      {/* Editor Modal / Panel */}
      {editorOpen && (
        <form onSubmit={handleSaveLesson} className="lb-card p-6 space-y-6 border-2 border-[#C9A84C]/50">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#0F2640]">
              {editingId ? `Edit Lesson: ${form.title_en}` : "Create New Lesson"}
            </h2>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="text-xs font-bold text-[#5A6B7C] hover:text-[#0F2640] cursor-pointer"
            >
              Close
            </button>
          </div>

          {/* Core Metadata & Workflow Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <select
              value={form.module_id}
              onChange={(e) => setForm({ ...form, module_id: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
            >
              {modules.map((m) => {
                const c = courseMap.get(m.course_id);
                return (
                  <option key={m.id} value={m.id}>
                    {c?.title_en ?? "Module"} — {m.title_en}
                  </option>
                );
              })}
            </select>

            <input
              type="text"
              required
              placeholder="Slug (e.g. sensation)"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />

            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as ContentStatus })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F2640]"
            >
              <option value="draft">Draft (hidden)</option>
              <option value="in_review">In Review (medical check)</option>
              <option value="published">Published (live)</option>
              <option value="coming_soon">Coming Soon</option>
            </select>

            {/* v3 §12 — free access for this lesson. */}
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

            <input
              type="number"
              min={1}
              placeholder="Duration (seconds)"
              value={form.video_duration_sec}
              onChange={(e) => setForm({ ...form, video_duration_sec: Number(e.target.value) })}
              className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>

          {formStatusExceedsCourse && formCourse && (
            <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-medium text-amber-800">
              Note: a lesson can&apos;t be more visible than its module (currently{" "}
              {formCourse.status.replace("_", " ")}). It will be saved as{" "}
              {effectiveStatus(form.status, formCourse.status).replace("_", " ")} until the
              module is published further.
            </p>
          )}

          {/* v3 §12 — inheritance note: this lesson is 'paid' itself but
              is free because its subject or module is free. */}
          {form.access_level === "paid" && formFreeSource.source === "subject" && (
            <p className="rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 px-4 py-2.5 text-xs font-medium text-[#047857]">
              {t.access.freeViaSubject.replace("{name}", formFreeSource.titleEn ?? "")}
            </p>
          )}
          {form.access_level === "paid" && formFreeSource.source === "module" && (
            <p className="rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 px-4 py-2.5 text-xs font-medium text-[#047857]">
              {t.access.freeViaModule.replace("{name}", formFreeSource.titleEn ?? "")}
            </p>
          )}

          {/* R2 Media Uploads (Video, Subtitles EN/AR, Arabic Dub, PDF EN/AR) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl bg-[#F5F0E8] p-4">
            {[
              { label: "Lesson Video (.mp4)", type: "video" as const, field: "r2_video_key" as const, accept: "video/mp4" },
              { label: "English Subtitles (.vtt)", type: "subtitle" as const, field: "r2_subtitles_en_key" as const, accept: ".vtt,text/vtt" },
              { label: "Arabic Subtitles (.vtt)", type: "subtitle" as const, field: "r2_subtitles_ar_key" as const, accept: ".vtt,text/vtt" },
              { label: "Arabic Dub Audio (.mp3/.m4a)", type: "audio" as const, field: "r2_audio_dub_ar_key" as const, accept: "audio/*" },
              { label: "Summary PDF (English)", type: "pdf" as const, field: "r2_pdf_en_key" as const, accept: "application/pdf" },
              { label: "Summary PDF (Arabic)", type: "pdf" as const, field: "r2_pdf_ar_key" as const, accept: "application/pdf" },
            ].map((item) => (
              <div key={item.field} className="space-y-1.5 bg-white rounded-xl p-3 border border-slate-200">
                <p className="text-xs font-bold text-[#0F2640]">{item.label}</p>
                <p className="text-[11px] text-[#5A6B7C] truncate font-latin">
                  {form[item.field] || "Not uploaded"}
                </p>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B3A5C] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer hover:bg-[#0F2640]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingField === item.field ? "Uploading..." : "Upload to R2"}</span>
                  <input
                    type="file"
                    accept={item.accept}
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files?.[0], item.type, item.field)}
                  />
                </label>
              </div>
            ))}
          </div>

          {/* Bilingual Summary & Transcript */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#0F2640]">Summary Bullet Points (EN, 1 per line)</label>
              <textarea
                rows={4}
                value={form.summary_points_en_text}
                onChange={(e) => setForm({ ...form, summary_points_en_text: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs"
              />
              <label className="text-xs font-bold text-[#0F2640]">Transcript (English)</label>
              <textarea
                rows={4}
                value={form.transcript_en}
                onChange={(e) => setForm({ ...form, transcript_en: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#0F2640]">Summary Bullet Points (AR, 1 per line)</label>
              <textarea
                rows={4}
                dir="rtl"
                value={form.summary_points_ar_text}
                onChange={(e) => setForm({ ...form, summary_points_ar_text: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs"
              />
              <label className="text-xs font-bold text-[#0F2640]">Transcript (Arabic)</label>
              <textarea
                rows={4}
                dir="rtl"
                value={form.transcript_ar}
                onChange={(e) => setForm({ ...form, transcript_ar: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs"
              />
            </div>
          </div>

          {/* MCQs Editor — v3 question bank (target 10-20 per lesson, no cap) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-sm font-bold text-[#0F2640]">Questions (MCQ bank)</h3>
              <span className="text-xs font-semibold text-[#5A6B7C]">
                {mcqs.filter((q) => q.question_en.trim().length > 0).length} questions
                in this lesson — target 10–20 per lesson
              </span>
              <button
                type="button"
                onClick={() => setMcqs([...mcqs, emptyMcq(mcqs.length)])}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F2640] hover:border-[#C9A84C] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add question
              </button>
            </div>
            {mcqs.map((q, qIdx) => (
              <div key={qIdx} className="rounded-xl border border-slate-200 p-4 space-y-2 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F2640]">Question #{qIdx + 1}</span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={q.is_free_preview}
                        onChange={(e) => {
                          const next = [...mcqs];
                          next[qIdx].is_free_preview = e.target.checked;
                          setMcqs(next);
                        }}
                      />
                      <span>Free Preview</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setMcqs(mcqs.filter((_, i) => i !== qIdx))}
                      className="text-xs font-bold text-red-600 hover:text-red-800 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    placeholder="Question (EN)"
                    value={q.question_en}
                    onChange={(e) => {
                      const next = [...mcqs];
                      next[qIdx].question_en = e.target.value;
                      setMcqs(next);
                    }}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                  />
                  <input
                    dir="rtl"
                    placeholder="السؤال (AR)"
                    value={q.question_ar}
                    onChange={(e) => {
                      const next = [...mcqs];
                      next[qIdx].question_ar = e.target.value;
                      setMcqs(next);
                    }}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((optIdx) => (
                    <input
                      key={optIdx}
                      placeholder={`Option ${optIdx + 1} (EN)`}
                      value={q.options_en[optIdx]}
                      onChange={(e) => {
                        const next = [...mcqs];
                        next[qIdx].options_en[optIdx] = e.target.value;
                        setMcqs(next);
                      }}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                    />
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <select
                    value={q.correct_index}
                    onChange={(e) => {
                      const next = [...mcqs];
                      next[qIdx].correct_index = Number(e.target.value);
                      setMcqs(next);
                    }}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  >
                    <option value={0}>Correct: Option 1</option>
                    <option value={1}>Correct: Option 2</option>
                    <option value={2}>Correct: Option 3</option>
                    <option value={3}>Correct: Option 4</option>
                  </select>
                  <input
                    placeholder="Explanation (EN)"
                    value={q.explanation_en}
                    onChange={(e) => {
                      const next = [...mcqs];
                      next[qIdx].explanation_en = e.target.value;
                      setMcqs(next);
                    }}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  />
                  <input
                    dir="rtl"
                    placeholder="الشرح (AR)"
                    value={q.explanation_ar}
                    onChange={(e) => {
                      const next = [...mcqs];
                      next[qIdx].explanation_ar = e.target.value;
                      setMcqs(next);
                    }}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  />
                </div>
              </div>
            ))}

            {/* Bulk add — paste a whole bank at once (parsed server-side).
                Saving the lesson is not needed first for an existing
                lesson, but a brand-new lesson must be saved once so it
                has an id to attach the questions to. */}
            <div className="rounded-xl border border-dashed border-[#C9A84C] bg-[#F5F0E8]/60 p-4 space-y-2">
              <h4 className="text-xs font-bold text-[#0F2640]">Bulk add questions</h4>
              <p className="text-xs leading-relaxed text-[#5A6B7C] whitespace-pre-line">
                {`One question per block, separated by a blank line.
First line: the question. Next 4 lines: the options — mark the correct one with a leading * (e.g. * 120 m/s), or add a line "Correct: 2" after the options. Optional last line: "Explanation: ...".
Options are inserted exactly as pasted — nothing is shuffled. Arabic fields stay empty; fill them in with Edit afterwards.`}
              </p>
              <textarea
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={"What is the fastest conduction speed?\n* 120 m/s\n12 m/s\n1.2 m/s\n1200 m/s\nExplanation: Myelinated fibres conduct fastest."}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs"
              />
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  disabled={bulkBusy || !editingId}
                  onClick={handleBulkAdd}
                  className="rounded-full bg-[#0F2640] px-4 py-2 text-xs font-bold text-white hover:bg-[#1B3A5C] cursor-pointer disabled:opacity-50"
                >
                  {bulkBusy ? "Adding…" : "Add pasted questions"}
                </button>
                {!editingId && (
                  <span className="text-xs text-[#5A6B7C]">
                    Save this new lesson first, then bulk-add to it.
                  </span>
                )}
              </div>
              {bulkMsg && (
                <p className="text-xs font-medium text-[#0F2640]">{bulkMsg}</p>
              )}
            </div>
          </div>

          {/* 6 Flashcards Editor */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#0F2640]">6 Smart Flashcards</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cards.map((c, cIdx) => (
                <div key={cIdx} className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>Card #{cIdx + 1}</span>
                    <label className="inline-flex items-center gap-1 font-normal">
                      <input
                        type="checkbox"
                        checked={c.is_free_preview}
                        onChange={(e) => {
                          const next = [...cards];
                          next[cIdx].is_free_preview = e.target.checked;
                          setCards(next);
                        }}
                      />
                      <span>Free Preview</span>
                    </label>
                  </div>
                  <input
                    placeholder="Front Term (EN)"
                    value={c.front_en}
                    onChange={(e) => {
                      const next = [...cards];
                      next[cIdx].front_en = e.target.value;
                      setCards(next);
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 px-2 text-xs"
                  />
                  <input
                    placeholder="Back Definition (EN)"
                    value={c.back_en}
                    onChange={(e) => {
                      const next = [...cards];
                      next[cIdx].back_en = e.target.value;
                      setCards(next);
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 px-2 text-xs"
                  />
                  <input
                    dir="rtl"
                    placeholder="المصطلح (AR)"
                    value={c.front_ar}
                    onChange={(e) => {
                      const next = [...cards];
                      next[cIdx].front_ar = e.target.value;
                      setCards(next);
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 px-2 text-xs"
                  />
                  <input
                    dir="rtl"
                    placeholder="التعريف (AR)"
                    value={c.back_ar}
                    onChange={(e) => {
                      const next = [...cards];
                      next[cIdx].back_ar = e.target.value;
                      setCards(next);
                    }}
                    className="w-full h-8 rounded-lg border border-slate-200 px-2 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button type="submit" className="lb-btn-gold h-11 px-6 text-sm cursor-pointer">
              Save Lesson
            </button>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="lb-btn-outline-navy h-11 px-5 text-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* §14 — Lessons grouped by Module → Subject (collapsible), instead
          of one flat list. */}
      {loading ? (
        <p className="text-sm text-[#5A6B7C]">Loading lessons...</p>
      ) : grouped.length === 0 ? (
        <AdminEmptyState
          title="No lessons match these filters"
          hint="Try a different module, subject or status — or create the first lesson."
          action={
            <button
              type="button"
              onClick={() => openEditor(null)}
              className="lb-btn-gold h-10 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New Lesson
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {grouped.map(({ course, subjects, orphanLessons }) => {
            const moduleKey = `module:${course.id}`;
            const moduleCollapsed = collapsed[moduleKey] ?? false;
            const moduleLessonCount =
              subjects.reduce((n, s) => n + s.lessons.length, 0) + orphanLessons.length;
            return (
              <div key={course.id} className="lb-card p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setCollapsed((c) => ({ ...c, [moduleKey]: !moduleCollapsed }))}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    {moduleCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#5A6B7C]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#5A6B7C]" />
                    )}
                    <span className="text-base font-bold text-[#0F2640]">
                      Module: {course.title_en}
                    </span>
                    <AdminStatusBadge status={course.status} />
                    <span className="text-xs text-[#5A6B7C]">
                      {moduleLessonCount} lesson(s)
                    </span>
                  </button>
                  <a
                    href={`/admin/modules/${course.id}`}
                    className="text-xs font-semibold text-[#0284C7] hover:underline"
                  >
                    Open module builder →
                  </a>
                </div>

                {!moduleCollapsed && (
                  <div className="space-y-4 pl-2">
                    {subjects.map(({ subject, lessons: subjectLessons }) => {
                      const subjectKey = `subject:${subject.id}`;
                      const subjectCollapsed = collapsed[subjectKey] ?? false;
                      return (
                        <div key={subject.id} className="border-l-2 border-[#E8D5B7] pl-4 space-y-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsed((c) => ({ ...c, [subjectKey]: !subjectCollapsed }))
                            }
                            className="flex items-center gap-2 text-left cursor-pointer"
                          >
                            {subjectCollapsed ? (
                              <ChevronRight className="h-4 w-4 text-[#5A6B7C]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#5A6B7C]" />
                            )}
                            <span className="text-sm font-bold text-[#0F2640]">
                              Subject: {subject.title_en}
                            </span>
                            <span className="text-xs text-[#5A6B7C]">
                              {subjectLessons.length} lesson(s)
                            </span>
                          </button>
                          {!subjectCollapsed && (
                            <div className="divide-y divide-slate-100">
                              {subjectLessons.map((l) => renderLessonRow(l))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {orphanLessons.length > 0 && (
                      <div className="border-l-2 border-red-200 pl-4 space-y-1">
                        <p className="text-sm font-bold text-red-700">
                          No subject ({orphanLessons.length} lesson(s) — their subject was deleted)
                        </p>
                        <div className="divide-y divide-slate-100">
                          {orphanLessons.map((l) => renderLessonRow(l))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminLessonsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#5A6B7C]">Loading lessons...</p>}>
      <AdminLessonsContent />
    </Suspense>
  );
}
