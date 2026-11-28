import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  buildModuleChecklist,
  lessonCompleteness,
  QUESTION_TARGET_MIN,
  QUESTION_TARGET_MAX,
  FLASHCARD_TARGET,
  type ModuleChecklistInput,
} from "@/lib/module-checklist";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(repoRoot, rel), "utf8");

const baseModule = {
  title_en: "Central Nervous System",
  description_en: "Brain and spinal cord.",
  price_egp: 300,
  status: "published" as const,
  thumbnail_key: "lessons/cns/thumb.png",
  exam_question_count: null,
  exam_pass_pct: 75,
  access_level: "paid" as const,
};

const baseLesson = {
  id: "lesson-1",
  module_id: "subject-1",
  title_en: "Sensation",
  status: "published" as const,
  r2_video_key: "lessons/sensation/video.mp4",
  medical_reviewed_at: "2026-11-28T10:00:00Z",
};

function input(overrides: Partial<ModuleChecklistInput> = {}): ModuleChecklistInput {
  return {
    module: baseModule,
    subjects: [{ id: "subject-1", title_en: "Physiology" }],
    lessons: [baseLesson],
    questionCounts: { "lesson-1": 12 },
    flashcardCounts: { "lesson-1": 6 },
    assetPresence: { "lesson-1": { hasSummary: true, hasPdf: true } },
    ...overrides,
  };
}

describe("lessonCompleteness", () => {
  it("marks a fully-stocked lesson complete", () => {
    const c = lessonCompleteness(baseLesson, 12, 6, { hasSummary: true, hasPdf: true });
    expect(c.complete).toBe(true);
    expect(c.hasVideo).toBe(true);
    expect(c.questionsOk).toBe(true);
    expect(c.flashcardsOk).toBe(true);
    expect(c.reviewed).toBe(true);
  });

  it("flags missing video, low questions and missing summary", () => {
    const c = lessonCompleteness(
      { ...baseLesson, r2_video_key: null, medical_reviewed_at: null },
      3,
      2,
      { hasSummary: false, hasPdf: false }
    );
    expect(c.complete).toBe(false);
    expect(c.hasVideo).toBe(false);
    expect(c.questionsOk).toBe(false);
    expect(c.flashcardsOk).toBe(false);
    expect(c.reviewed).toBe(false);
  });

  it(`question target is ${QUESTION_TARGET_MIN}–${QUESTION_TARGET_MAX} and flashcards target is ${FLASHCARD_TARGET}`, () => {
    expect(QUESTION_TARGET_MIN).toBe(10);
    expect(QUESTION_TARGET_MAX).toBe(20);
    expect(FLASHCARD_TARGET).toBe(6);
    expect(lessonCompleteness(baseLesson, 9, 6, { hasSummary: true, hasPdf: true }).questionsOk).toBe(false);
    expect(lessonCompleteness(baseLesson, 10, 6, { hasSummary: true, hasPdf: true }).questionsOk).toBe(true);
    expect(lessonCompleteness(baseLesson, 20, 6, { hasSummary: true, hasPdf: true }).questionsOk).toBe(true);
    expect(lessonCompleteness(baseLesson, 21, 6, { hasSummary: true, hasPdf: true }).questionsOk).toBe(false);
  });
});

describe("buildModuleChecklist", () => {
  it("reports a complete module as ready", () => {
    const cl = buildModuleChecklist(input());
    expect(cl.ready).toBe(true);
    expect(cl.blockingCount).toBe(0);
    expect(cl.doneCount).toBe(cl.totalCount);
    expect(cl.lessons).toHaveLength(1);
  });

  it("flags an empty module: no price, no subjects, no lessons, no video", () => {
    const cl = buildModuleChecklist(
      input({
        module: { ...baseModule, price_egp: 0, thumbnail_key: null, description_en: "" },
        subjects: [],
        lessons: [],
        questionCounts: {},
        flashcardCounts: {},
        assetPresence: {},
      })
    );
    expect(cl.ready).toBe(false);
    expect(cl.blockingCount).toBeGreaterThan(0);
    const byId = new Map(cl.items.map((i) => [i.id, i]));
    expect(byId.get("price")?.done).toBe(false);
    expect(byId.get("price")?.severity).toBe("blocker");
    expect(byId.get("subjects")?.done).toBe(false);
    expect(byId.get("lessons")?.done).toBe(false);
    expect(byId.get("lessons-video")?.done).toBe(false);
  });

  it("names the lessons missing a video / summary / questions", () => {
    const cl = buildModuleChecklist(
      input({
        lessons: [
          baseLesson,
          { ...baseLesson, id: "lesson-2", title_en: "Action Potential", r2_video_key: null },
        ],
        questionCounts: { "lesson-1": 12, "lesson-2": 3 },
        flashcardCounts: { "lesson-1": 6, "lesson-2": 6 },
        assetPresence: {
          "lesson-1": { hasSummary: true, hasPdf: true },
          "lesson-2": { hasSummary: false, hasPdf: false },
        },
      })
    );
    const byId = new Map(cl.items.map((i) => [i.id, i]));
    expect(byId.get("lessons-video")?.detail).toContain("Action Potential");
    expect(byId.get("lessons-summary")?.detail).toContain("Action Potential");
    expect(byId.get("lessons-questions")?.detail).toContain("Action Potential: 3 questions");
    expect(byId.get("lessons-video")?.done).toBe(false);
    expect(cl.ready).toBe(false);
  });

  it("flags a published lesson that was never medically reviewed as a blocker", () => {
    const cl = buildModuleChecklist(
      input({
        lessons: [{ ...baseLesson, medical_reviewed_at: null }],
      })
    );
    const item = cl.items.find((i) => i.id === "lessons-reviewed");
    expect(item?.done).toBe(false);
    expect(item?.severity).toBe("blocker");
    expect(item?.detail).toContain("Sensation");
  });

  it("warns when the exam asks for more questions than the bank holds", () => {
    const cl = buildModuleChecklist(
      input({
        module: { ...baseModule, exam_question_count: 50 },
        questionCounts: { "lesson-1": 12 },
      })
    );
    const item = cl.items.find((i) => i.id === "exam-count");
    expect(item?.done).toBe(false);
    expect(item?.severity).toBe("warning");
    expect(item?.detail).toContain("50");
    expect(item?.detail).toContain("12");
  });

  it("accepts a blank exam count (whole bank) when the bank is non-empty", () => {
    const cl = buildModuleChecklist(input());
    const item = cl.items.find((i) => i.id === "exam-count");
    expect(item?.done).toBe(true);
    expect(item?.label).toContain("whole bank");
  });
});

describe("§14 admin restructure — static guards", () => {
  it("AdminShell groups the nav (Content / Assessment / Sales / People / Setup) and drops Products", () => {
    const shell = read("components/AdminShell.tsx");
    for (const heading of ["Content", "Assessment", "Sales", "People", "Setup"]) {
      expect(shell).toContain(`heading: "${heading}"`);
    }
    expect(shell).not.toMatch(/label:\s*"Products"/);
    expect(shell).toContain("/admin/modules/");
    // The builder keeps the Modules item active while building.
    expect(shell).toContain('pathname.startsWith("/admin/modules/")');
  });

  it("/admin/products redirects to /admin/courses (no dead link)", () => {
    const products = read("app/admin/products/page.tsx");
    expect(products).toContain('redirect("/admin/courses")');
    expect(products).not.toContain("Old Price");
  });

  it("the module create API accepts a cleaned payload (category optional, thumbnail accepted)", () => {
    const route = read("app/api/admin/courses/route.ts");
    expect(route).toContain('category: z.enum([');
    expect(route).toContain('.default("physiology")');
    expect(route).toContain("thumbnail_key");
    // Builder payload endpoint.
    expect(route).toContain('searchParams.get("id")');
    expect(route).toContain("flashcardCounts");
    expect(route).toContain("assetPresence");
  });

  it("the module form no longer shows the course leftovers", () => {
    const page = read("app/admin/courses/page.tsx");
    expect(page).not.toContain("old_price_egp");
    expect(page).not.toContain("CATEGORY_LABELS");
    expect(page).not.toContain('"Old Price');
    expect(page).not.toContain("value=\"physiology\"");
    expect(page).toContain("/admin/modules/");
    expect(page).toContain("description_ar");
  });

  it("the module builder page exists and covers basics, subjects, lessons, questions and checklist", () => {
    const builder = read("app/admin/modules/[id]/page.tsx");
    for (const needle of [
      "Module basics",
      "Publish checklist",
      "Subjects &",
      "Add subject",
      "Questions",
      "10–20",
      "Flashcards",
      "Medically reviewed",
      "Publish module",
      "thumbnail_key",
      "exam_question_count",
    ]) {
      expect(builder).toContain(needle);
    }
    expect(builder).not.toContain("createBrowserSupabaseClient");
  });

  it("the lessons page groups by module/subject and links back to the builder", () => {
    const lessons = read("app/admin/lessons/page.tsx");
    expect(lessons).toContain("Module:");
    expect(lessons).toContain("Subject:");
    expect(lessons).toContain("Back to module builder");
    expect(lessons).toContain("Open module builder");
    expect(lessons).toContain("subjectParam");
    expect(lessons).toContain("flashcardCounts");
    // The flat table is gone.
    expect(lessons).not.toContain("Lessons Table");
  });

  it("no browser Supabase client in any admin page or component", () => {
    const files = [
      "components/AdminShell.tsx",
      "components/AdminUI.tsx",
      "app/admin/courses/page.tsx",
      "app/admin/lessons/page.tsx",
      "app/admin/modules/[id]/page.tsx",
      "app/admin/products/page.tsx",
    ];
    for (const f of files) {
      expect(read(f)).not.toContain("createBrowserSupabaseClient");
    }
  });
});
