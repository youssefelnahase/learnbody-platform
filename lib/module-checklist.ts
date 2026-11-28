/**
 * LearnBody §14 — module builder publish checklist (pure, no I/O).
 *
 * One shared helper for the module builder: given a module, its subjects,
 * its lessons and the per-lesson content counts, it reports (a) a
 * per-lesson completeness breakdown and (b) the publish checklist — what
 * is missing before the module can go live. Publishing is a human
 * decision: the checklist WARNS, it never blocks (the builder's Publish
 * action asks for confirmation when items are open).
 *
 * Targets (decided 2026-11-28): 10–20 questions per lesson; final-exam
 * pass mark 75%; certificate gate 90% of lessons completed.
 */
import type { AccessLevel, ContentStatus } from "@/lib/types";

export const QUESTION_TARGET_MIN = 10;
export const QUESTION_TARGET_MAX = 20;
export const FLASHCARD_TARGET = 6;

export interface ChecklistLesson {
  id: string;
  module_id: string;
  title_en: string;
  status: ContentStatus;
  r2_video_key: string | null;
  medical_reviewed_at: string | null;
}

export interface ChecklistAsset {
  /** Lesson has a written summary (points or text, either language). */
  hasSummary: boolean;
  /** Lesson has a summary PDF (either language). */
  hasPdf: boolean;
}

export interface LessonCompleteness {
  lessonId: string;
  titleEn: string;
  hasVideo: boolean;
  hasSummary: boolean;
  hasPdf: boolean;
  questionCount: number;
  questionsOk: boolean;
  flashcardCount: number;
  flashcardsOk: boolean;
  reviewed: boolean;
  published: boolean;
  /** Every content piece present (video + summary + questions + flashcards). */
  complete: boolean;
}

export function lessonCompleteness(
  lesson: ChecklistLesson,
  questionCount: number,
  flashcardCount: number,
  asset: ChecklistAsset | null | undefined
): LessonCompleteness {
  const hasVideo = Boolean(lesson.r2_video_key);
  const hasSummary = Boolean(asset?.hasSummary);
  const hasPdf = Boolean(asset?.hasPdf);
  const questionsOk =
    questionCount >= QUESTION_TARGET_MIN && questionCount <= QUESTION_TARGET_MAX;
  const flashcardsOk = flashcardCount >= FLASHCARD_TARGET;
  return {
    lessonId: lesson.id,
    titleEn: lesson.title_en,
    hasVideo,
    hasSummary,
    hasPdf,
    questionCount,
    questionsOk,
    flashcardCount,
    flashcardsOk,
    reviewed: Boolean(lesson.medical_reviewed_at),
    published: lesson.status === "published",
    complete: hasVideo && hasSummary && questionsOk && flashcardsOk,
  };
}

export interface ChecklistItem {
  id: string;
  label: string;
  detail?: string;
  done: boolean;
  /** "blocker" = the module should not go live without it; "warning" = worth fixing. */
  severity: "blocker" | "warning";
}

export interface ModuleChecklistInput {
  module: {
    title_en: string;
    description_en: string | null;
    price_egp: number;
    status: ContentStatus;
    thumbnail_key: string | null;
    exam_question_count?: number | null;
    exam_pass_pct?: number | null;
    access_level?: AccessLevel;
  } | null;
  subjects: Array<{ id: string; title_en: string }>;
  lessons: ChecklistLesson[];
  questionCounts: Record<string, number>;
  flashcardCounts: Record<string, number>;
  assetPresence: Record<string, ChecklistAsset>;
}

export interface ModuleChecklist {
  items: ChecklistItem[];
  doneCount: number;
  totalCount: number;
  /** Every item done. */
  ready: boolean;
  /** Number of open blocker items. */
  blockingCount: number;
  /** Per-lesson completeness (same order as the input lessons). */
  lessons: LessonCompleteness[];
}

export function buildModuleChecklist(input: ModuleChecklistInput): ModuleChecklist {
  const { module, subjects, lessons } = input;
  const items: ChecklistItem[] = [];

  items.push({
    id: "title",
    label: "Module title set",
    done: Boolean(module?.title_en?.trim()),
    severity: "blocker",
  });
  items.push({
    id: "description",
    label: "Module description set",
    detail: "Shown on the module page — a line or two about what the module covers.",
    done: Boolean(module?.description_en?.trim()),
    severity: "warning",
  });
  items.push({
    id: "price",
    label: "Module price set",
    detail:
      "A module with price 0 shows no price and cannot be bought. Set the price when you publish.",
    done: (module?.price_egp ?? 0) > 0,
    severity: "blocker",
  });
  items.push({
    id: "thumbnail",
    label: "Module thumbnail set",
    done: Boolean(module?.thumbnail_key),
    severity: "warning",
  });
  items.push({
    id: "subjects",
    label: "At least one subject",
    detail: "Subjects are the materials inside the module (e.g. Physiology, Anatomy).",
    done: subjects.length > 0,
    severity: "blocker",
  });
  items.push({
    id: "lessons",
    label: "At least one lesson",
    done: lessons.length > 0,
    severity: "blocker",
  });

  const lessonRows = lessons.map((l) =>
    lessonCompleteness(
      l,
      input.questionCounts[l.id] ?? 0,
      input.flashcardCounts[l.id] ?? 0,
      input.assetPresence[l.id]
    )
  );

  const missingVideo = lessonRows.filter((l) => !l.hasVideo);
  items.push({
    id: "lessons-video",
    label: `All lessons have a video (${lessonRows.length - missingVideo.length}/${lessonRows.length})`,
    detail:
      missingVideo.length > 0
        ? `Missing video: ${missingVideo.map((l) => l.titleEn).join(", ")}`
        : undefined,
    done: lessons.length > 0 && missingVideo.length === 0,
    severity: "blocker",
  });

  const missingSummary = lessonRows.filter((l) => !l.hasSummary);
  items.push({
    id: "lessons-summary",
    label: `All lessons have a summary (${lessonRows.length - missingSummary.length}/${lessonRows.length})`,
    detail:
      missingSummary.length > 0
        ? `Missing summary: ${missingSummary.map((l) => l.titleEn).join(", ")}`
        : undefined,
    done: lessons.length > 0 && missingSummary.length === 0,
    severity: "warning",
  });

  const lowQuestions = lessonRows.filter((l) => !l.questionsOk);
  items.push({
    id: "lessons-questions",
    label: `All lessons have ${QUESTION_TARGET_MIN}–${QUESTION_TARGET_MAX} questions (${lessonRows.length - lowQuestions.length}/${lessonRows.length})`,
    detail:
      lowQuestions.length > 0
        ? lowQuestions
            .map((l) => `${l.titleEn}: ${l.questionCount} question${l.questionCount === 1 ? "" : "s"}`)
            .join("; ")
        : undefined,
    done: lessons.length > 0 && lowQuestions.length === 0,
    severity: "warning",
  });

  const lowCards = lessonRows.filter((l) => !l.flashcardsOk);
  items.push({
    id: "lessons-flashcards",
    label: `All lessons have ${FLASHCARD_TARGET} flashcards (${lessonRows.length - lowCards.length}/${lessonRows.length})`,
    detail:
      lowCards.length > 0
        ? lowCards
            .map((l) => `${l.titleEn}: ${l.flashcardCount} card${l.flashcardCount === 1 ? "" : "s"}`)
            .join("; ")
        : undefined,
    done: lessons.length > 0 && lowCards.length === 0,
    severity: "warning",
  });

  const unreviewed = lessonRows.filter((l) => !l.reviewed && l.published);
  items.push({
    id: "lessons-reviewed",
    label: "Published lessons are medically reviewed",
    detail:
      unreviewed.length > 0
        ? `Published without review: ${unreviewed.map((l) => l.titleEn).join(", ")}`
        : undefined,
    done: unreviewed.length === 0,
    severity: "blocker",
  });

  const bankTotal = lessonRows.reduce((sum, l) => sum + l.questionCount, 0);
  const examCount = module?.exam_question_count ?? null;
  items.push({
    id: "exam-count",
    label:
      examCount === null
        ? `Final exam uses the whole bank (${bankTotal} questions)`
        : `Final exam draws ${examCount} questions from the bank (${bankTotal} available)`,
    detail:
      examCount !== null && examCount > bankTotal
        ? `The exam asks for ${examCount} questions but the bank only has ${bankTotal} — lower the count or add questions.`
        : undefined,
    done: bankTotal > 0 && (examCount === null || examCount <= bankTotal),
    severity: "warning",
  });

  const doneCount = items.filter((i) => i.done).length;
  return {
    items,
    doneCount,
    totalCount: items.length,
    ready: doneCount === items.length,
    blockingCount: items.filter((i) => !i.done && i.severity === "blocker").length,
    lessons: lessonRows,
  };
}
