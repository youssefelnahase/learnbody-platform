/**
 * LearnBody v3.0 Phase 2 — question-bank helpers (pure, no I/O).
 *
 * Shared by the questions page (shuffle + scoring on the client), the
 * attempt API (server-side scoring — the client's score is never
 * trusted), and the admin bulk-add parser (server-side).
 */
import type { Question } from "@/lib/types";

export type QuizMode = "reveal" | "exam" | "study";

/** One answered question inside an attempt. */
export interface AttemptAnswer {
  question_id: string;
  selected_index: number;
  correct: boolean;
}

/** Small deterministic PRNG (mulberry32) so shuffles are testable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A shuffled permutation of [0..n). Pass a seed for a deterministic
 * order (tests); omit it for a fresh random order per attempt.
 */
export function shuffledOptionOrder(n: number, seed?: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const rand = seed === undefined ? Math.random : mulberry32(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Score an attempt against the bank. The server recomputes this from the
 * database rows — a client-supplied `correct` flag is ignored.
 * Answers naming an unknown question, or with an out-of-range index,
 * count as incorrect and are dropped from the scored list.
 */
export function scoreAttempt(
  answers: Array<{ question_id: string; selected_index: number }>,
  questions: Question[]
): { score: number; total: number; scored: AttemptAnswer[] } {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const scored: AttemptAnswer[] = [];
  for (const a of answers) {
    const q = byId.get(a.question_id);
    if (!q) continue;
    const validIndex =
      Number.isInteger(a.selected_index) &&
      a.selected_index >= 0 &&
      a.selected_index < q.options_en.length;
    scored.push({
      question_id: a.question_id,
      selected_index: validIndex ? a.selected_index : -1,
      correct: validIndex && a.selected_index === q.correct_index,
    });
  }
  return {
    score: scored.filter((a) => a.correct).length,
    total: questions.length,
    scored,
  };
}

/** One question parsed out of a pasted bulk-add block. */
export interface ParsedBulkQuestion {
  question_en: string;
  options_en: [string, string, string, string];
  correct_index: number;
  explanation_en: string;
}

/**
 * Bulk-add format (documented in the admin UI, one question per block,
 * blocks separated by a blank line):
 *
 *   What is the fastest conduction speed?
 *   * 120 m/s
 *   12 m/s
 *   1.2 m/s
 *   1200 m/s
 *   Explanation: Myelinated fibres conduct fastest.
 *
 * Rules:
 * - First line = the question (an optional "Q:" prefix is stripped).
 * - The next 4 lines = the options. The correct one is marked with a
 *   leading "*" (e.g. "* 120 m/s") — or, instead, a "Correct: N" line
 *   (1-based option number) after the options. A leading "A:"/"-"
 *   bullet on option lines is stripped.
 * - An optional "Explanation:" line after the options.
 * - Arabic is not pasted here (question_ar / options_ar stay empty and
 *   can be filled in with Edit afterwards).
 * - Nothing is shuffled: options are inserted in pasted order and
 *   correct_index points at the marked option.
 */
export const BULK_ADD_FORMAT_HELP = [
  "One question per block, separated by a blank line.",
  "First line: the question.",
  "Next 4 lines: the options — mark the correct one with a leading * (e.g. * 120 m/s).",
  "Or add a line 'Correct: 2' after the options (1 = first option).",
  "Optional last line: 'Explanation: ...'.",
  "Options are inserted exactly as pasted — nothing is shuffled.",
].join("\n");

export interface BulkParseResult {
  questions: ParsedBulkQuestion[];
  /** 1-based block numbers that failed, with the reason. */
  errors: Array<{ block: number; message: string }>;
}

export function parseBulkQuestions(text: string): BulkParseResult {
  const questions: ParsedBulkQuestion[] = [];
  const errors: Array<{ block: number; message: string }> = [];

  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  blocks.forEach((block, blockIdx) => {
    const blockNo = blockIdx + 1;
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) return;

    const questionLine = lines[0].replace(/^Q:\s*/i, "");
    if (!questionLine) {
      errors.push({ block: blockNo, message: "Missing question text." });
      return;
    }

    let correctFromMarker: number | null = null;
    let correctFromLine: number | null = null;
    let explanation = "";
    const options: string[] = [];

    for (const raw of lines.slice(1)) {
      const explMatch = raw.match(/^Explanation:\s*(.+)$/i);
      if (explMatch) {
        explanation = explMatch[1].trim();
        continue;
      }
      const correctMatch = raw.match(/^Correct:\s*(\d+)\s*$/i);
      if (correctMatch) {
        correctFromLine = Number(correctMatch[1]) - 1;
        continue;
      }
      // Option line: strip a leading "A:" / "-" bullet and a "*" marker.
      let line = raw.replace(/^(?:[A-Da-d]:|-)\s*/, "");
      let marked = false;
      if (line.startsWith("*")) {
        marked = true;
        line = line.slice(1).trim();
      }
      if (options.length >= 4) {
        errors.push({ block: blockNo, message: "More than 4 options — keep exactly 4." });
        return;
      }
      if (!line) {
        errors.push({ block: blockNo, message: "Empty option line." });
        return;
      }
      if (marked) {
        if (correctFromMarker !== null) {
          errors.push({ block: blockNo, message: "Two options are marked * — mark only one." });
          return;
        }
        correctFromMarker = options.length;
      }
      options.push(line);
    }

    if (options.length !== 4) {
      errors.push({
        block: blockNo,
        message: `Expected exactly 4 options, found ${options.length}.`,
      });
      return;
    }

    const correctIndex = correctFromMarker ?? correctFromLine;
    if (correctIndex === null || correctIndex === undefined) {
      errors.push({
        block: blockNo,
        message: "No correct answer marked — put * before the correct option or add a 'Correct: N' line.",
      });
      return;
    }
    if (correctIndex < 0 || correctIndex > 3) {
      errors.push({ block: blockNo, message: "'Correct: N' must be between 1 and 4." });
      return;
    }

    questions.push({
      question_en: questionLine,
      options_en: options as [string, string, string, string],
      correct_index: correctIndex,
      explanation_en: explanation,
    });
  });

  return { questions, errors };
}
