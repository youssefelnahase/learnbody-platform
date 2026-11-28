import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import {
  parseBulkQuestions,
  scoreAttempt,
  shuffledOptionOrder,
} from "@/lib/questions";
import type { Question } from "@/lib/types";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(repoRoot, rel), "utf8");
const migration005 = read("supabase/migrations/005_question_attempts.sql");

const makeQuestion = (over: Partial<Question> = {}): Question => ({
  id: "q1",
  lesson_id: "lesson-1",
  question_en: "Which structure turns a stimulus into a signal?",
  question_ar: null,
  options_en: ["Receptor", "Axon", "Synapse", "Myelin"],
  options_ar: null,
  correct_index: 0,
  explanation_en: "Receptors transduce the stimulus.",
  explanation_ar: null,
  is_free_preview: false,
  sort_order: 1,
  ...over,
});

describe("migration 005 (question_attempts)", () => {
  it("creates the table with the specified columns, check and defaults", () => {
    expect(migration005).toContain("create table if not exists public.question_attempts");
    expect(migration005).toContain("user_id uuid not null references public.profiles(id) on delete cascade");
    expect(migration005).toContain("lesson_id uuid not null references public.lessons(id) on delete cascade");
    expect(migration005).toContain("check (mode in ('reveal', 'exam', 'study'))");
    expect(migration005).toContain("score integer not null default 0");
    expect(migration005).toContain("total integer not null");
    expect(migration005).toContain("answers jsonb not null default '[]'::jsonb");
    expect(migration005).toContain("created_at timestamptz not null default now()");
  });

  it("enables RLS with own-insert / own-select policies and the indexes", () => {
    expect(migration005).toContain("enable row level security");
    expect(migration005).toContain("Users can insert their own question attempts");
    expect(migration005).toContain("Users can view their own question attempts");
    expect(migration005).toContain("question_attempts_user_lesson_idx");
    expect(migration005).toContain("(user_id, lesson_id)");
    expect(migration005).toContain("question_attempts_lesson_idx");
  });

  it("is idempotent", () => {
    expect(migration005).toContain("if not exists");
    expect(migration005).toContain("drop policy if exists");
  });
});

describe("bulk-add parser", () => {
  const sample = [
    "What is the fastest conduction speed?",
    "* 120 m/s",
    "12 m/s",
    "1.2 m/s",
    "1200 m/s",
    "Explanation: Myelinated fibres conduct fastest.",
    "",
    "Which receptor detects pain?",
    "Photoreceptors",
    "Baroreceptors",
    "Chemoreceptors",
    "Thermoreceptors",
    "Correct: 3",
  ].join("\n");

  it("parses * markers and Correct: N lines, in pasted order", () => {
    const { questions, errors } = parseBulkQuestions(sample);
    expect(errors).toEqual([]);
    expect(questions).toHaveLength(2);
    expect(questions[0].question_en).toBe("What is the fastest conduction speed?");
    expect(questions[0].options_en).toEqual(["120 m/s", "12 m/s", "1.2 m/s", "1200 m/s"]);
    expect(questions[0].correct_index).toBe(0);
    expect(questions[0].explanation_en).toBe("Myelinated fibres conduct fastest.");
    // "Correct: 3" is 1-based and the option order is NOT shuffled.
    expect(questions[1].options_en[2]).toBe("Chemoreceptors");
    expect(questions[1].correct_index).toBe(2);
  });

  it("reports blocks with no correct marker or wrong option count", () => {
    const bad = [
      "Question without a marker?",
      "A",
      "B",
      "C",
      "D",
      "",
      "Too few options?",
      "* A",
      "B",
    ].join("\n");
    const { questions, errors } = parseBulkQuestions(bad);
    expect(questions).toHaveLength(0);
    expect(errors).toHaveLength(2);
    expect(errors[0].message).toMatch(/No correct answer/);
    expect(errors[1].message).toMatch(/exactly 4 options/);
  });

  it("keeps valid blocks when one block fails", () => {
    const mixed = [
      "Good question?",
      "* Yes",
      "No",
      "Maybe",
      "Never",
      "",
      "Bad question?",
      "A",
      "B",
      "C",
      "D",
    ].join("\n");
    const { questions, errors } = parseBulkQuestions(mixed);
    expect(questions).toHaveLength(1);
    expect(errors).toHaveLength(1);
  });
});

describe("attempt scoring (server-side rule)", () => {
  const bank = [
    makeQuestion({ id: "q1", correct_index: 0 }),
    makeQuestion({ id: "q2", correct_index: 2, options_en: ["A", "B", "C", "D"] }),
  ];

  it("scores from the bank rows, ignoring any client-supplied flag", () => {
    const res = scoreAttempt(
      [
        { question_id: "q1", selected_index: 0 },
        { question_id: "q2", selected_index: 1 },
      ],
      bank
    );
    expect(res.score).toBe(1);
    expect(res.total).toBe(2);
    expect(res.scored[0].correct).toBe(true);
    expect(res.scored[1].correct).toBe(false);
  });

  it("drops answers for unknown questions and out-of-range indexes", () => {
    const res = scoreAttempt(
      [
        { question_id: "q1", selected_index: 0 },
        { question_id: "ghost", selected_index: 0 },
        { question_id: "q2", selected_index: 9 },
      ],
      bank
    );
    expect(res.scored).toHaveLength(2);
    expect(res.score).toBe(1);
  });
});

describe("option shuffling", () => {
  it("is a permutation of the original indexes", () => {
    const order = shuffledOptionOrder(4);
    expect([...order].sort()).toEqual([0, 1, 2, 3]);
  });

  it("is deterministic with a seed (tests) and varies without one", () => {
    expect(shuffledOptionOrder(4, 42)).toEqual(shuffledOptionOrder(4, 42));
    expect(shuffledOptionOrder(4, 7)).not.toEqual(shuffledOptionOrder(4, 42));
  });
});

describe("questions i18n", () => {
  it("keeps the questions keys aligned between EN and AR", () => {
    expect(Object.keys(ar.questions).sort()).toEqual(Object.keys(en.questions).sort());
  });

  it("has the mode names and result strings in both languages", () => {
    for (const dict of [en, ar]) {
      expect(dict.questions.revealMode).toBeTruthy();
      expect(dict.questions.examMode).toBeTruthy();
      expect(dict.questions.studyMode).toBeTruthy();
      expect(dict.questions.questionOf).toContain("{x}");
      expect(dict.questions.questionOf).toContain("{y}");
      expect(dict.questions.youScored).toContain("{score}");
      expect(dict.questions.practiceButton).toContain("{n}");
    }
  });
});

describe("questions page wiring (source checks)", () => {
  it("catalog exposes the questions-page loader and the question count", () => {
    const catalog = read("lib/data/catalog.ts");
    expect(catalog).toContain("getLessonQuestionsPage");
    expect(catalog).toContain("questionCount: questions.length");
    expect(catalog).toContain("is_free_preview");
  });

  it("the lesson page links to the questions page and no longer renders MCQs inline", () => {
    const workspace = read("components/CourseWorkspace.tsx");
    expect(workspace).toContain("/questions/${encodeURIComponent(activeLesson.slug)}");
    expect(workspace).toContain("t.questions.practiceButton");
    expect(workspace).not.toContain("McqWidget");
    expect(workspace).not.toContain('"quiz"');
  });

  it("the questions page and attempt API exist, and the quiz uses plain fetch", () => {
    const page = read("app/modules/[slug]/questions/[lessonSlug]/page.tsx");
    expect(page).toContain("getLessonQuestionsPage");
    expect(page).toContain("QuestionsQuiz");
    const api = read("app/api/questions/attempt/route.ts");
    expect(api).toContain("scoreAttempt");
    expect(api).toContain("question_attempts");
    const quiz = read("components/QuestionsQuiz.tsx");
    expect(quiz).toContain('fetch("/api/questions/attempt"');
  });

  it("no page or component creates a Supabase browser client", () => {
    for (const rel of [
      "components/QuestionsQuiz.tsx",
      "components/CourseWorkspace.tsx",
      "app/modules/[slug]/questions/[lessonSlug]/page.tsx",
      "app/api/questions/attempt/route.ts",
      "app/admin/lessons/page.tsx",
    ]) {
      expect(read(rel)).not.toContain("createBrowserSupabaseClient");
    }
  });

  it("admin bulk-add route parses server-side and inserts in pasted order", () => {
    const route = read("app/api/admin/lessons/questions/bulk/route.ts");
    expect(route).toContain("parseBulkQuestions");
    expect(route).toContain("requireAdmin");
    expect(route).toContain("sort_order");
  });
});
