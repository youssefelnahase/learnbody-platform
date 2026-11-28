/**
 * LearnBody v3.0 Phase 3 — final-exam helpers (pure, no I/O).
 *
 * Shared by the exam page (building the exam set), the attempt API
 * (server-side scoring + the 90% gate — the client's score is never
 * trusted), and the certificate upsert.
 */
import { mulberry32 } from "@/lib/questions";
import type { Question } from "@/lib/types";

/** Pass mark, percent — decided 2026-11-28 (spec §5.1 / §11). */
export const EXAM_PASS_PCT_DEFAULT = 75;
/** Lessons that must be completed before the final exam opens. */
export const EXAM_UNLOCK_PCT = 90;

/**
 * The 90% gate: the final exam opens once the student has completed
 * at least 90% of the module's lessons. Integer math so 9/10 is
 * exactly 90% and never a float rounding miss.
 */
export function examGate(completedCount: number, totalCount: number): {
  completedCount: number;
  totalCount: number;
  remaining: number;
  pct: number;
  unlocked: boolean;
} {
  const total = Math.max(0, totalCount);
  const completed = Math.max(0, Math.min(completedCount, total));
  const remaining = total - completed;
  return {
    completedCount: completed,
    totalCount: total,
    remaining,
    pct: total === 0 ? 0 : Math.round((completed / total) * 100),
    unlocked: total > 0 && completed * 100 >= EXAM_UNLOCK_PCT * total,
  };
}

/**
 * Build the exam set from the whole module bank (questions from ALL
 * lessons in the module): shuffle, then take N = the module's
 * exam_question_count. When the count is unset / non-positive / larger
 * than the bank, the whole available bank is used — questions are
 * never invented.
 */
export function buildExamSet<T extends { id: string }>(
  bank: T[],
  examQuestionCount: number | null | undefined,
  seed?: number
): T[] {
  const shuffled = [...bank];
  const rand = seed === undefined ? Math.random : mulberry32(seed);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const n =
    typeof examQuestionCount === "number" &&
    Number.isFinite(examQuestionCount) &&
    examQuestionCount > 0
      ? Math.floor(examQuestionCount)
      : shuffled.length;
  return shuffled.slice(0, Math.min(n, shuffled.length));
}

/** Pass/fail against the module's pass mark (default 75%). */
export function examPassed(
  score: number,
  total: number,
  passPct: number | null | undefined
): boolean {
  if (total <= 0) return false;
  const pct =
    typeof passPct === "number" && Number.isFinite(passPct) && passPct > 0
      ? passPct
      : EXAM_PASS_PCT_DEFAULT;
  return score * 100 >= pct * total;
}

/**
 * Which lessons to revise after a failed attempt: the lessons whose
 * questions were answered wrong. Returns the lesson ids (and, when the
 * caller passes titles, the titles) in first-wrong-answer order.
 */
export function lessonsToRevise(
  scored: Array<{ question_id: string; correct: boolean }>,
  questionLesson: Map<string, string>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const a of scored) {
    if (a.correct) continue;
    const lessonId = questionLesson.get(a.question_id);
    if (lessonId && !seen.has(lessonId)) {
      seen.add(lessonId);
      out.push(lessonId);
    }
  }
  return out;
}

/**
 * The human-readable certificate code printed on the PDF, derived
 * from the certificate row id (no separate sequence to keep in sync).
 */
export function certificateCode(certificateId: string, issuedAt: string | Date): string {
  const year = new Date(issuedAt).getFullYear();
  const short = String(certificateId).replace(/-/g, "").slice(0, 8).toUpperCase();
  return `LB-${year}-${short}`;
}

/**
 * Display name for the certificate: the profile name when it survives
 * WinAnsi sanitising (the PDF uses StandardFonts, like the watermark
 * stamp), otherwise the email's local part, otherwise a plain fallback
 * — never a blank name on a certificate.
 */
export function certificateDisplayName(name: string | null | undefined, email: string): string {
  const clean = (name ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean) return clean;
  const local = String(email ?? "").split("@")[0].trim();
  if (local) return local;
  return "LearnBody Student";
}

export interface CertificateUpsertRow {
  user_id: string;
  module_id: string;
  exam_attempt_id: string;
  student_name: string;
  issued_at: string;
  r2_pdf_key: string;
}

/**
 * The row a passing attempt writes to `certificates`. The upsert key
 * is the UNIQUE (user_id, module_id) constraint from migration 006 —
 * re-passing overwrites the same row, never a duplicate.
 */
export function buildCertificateUpsertRow(params: {
  userId: string;
  moduleId: string;
  examAttemptId: string;
  studentName: string;
  r2PdfKey: string;
  issuedAt?: Date;
}): { row: CertificateUpsertRow; onConflict: string } {
  return {
    row: {
      user_id: params.userId,
      module_id: params.moduleId,
      exam_attempt_id: params.examAttemptId,
      student_name: params.studentName,
      issued_at: (params.issuedAt ?? new Date()).toISOString(),
      r2_pdf_key: params.r2PdfKey,
    },
    onConflict: "user_id,module_id",
  };
}

/** R2 key for a generated certificate PDF in the private bucket. */
export function certificateR2Key(
  userId: string,
  moduleSlug: string,
  issuedAt: Date = new Date()
): string {
  const stamp = issuedAt.toISOString().replace(/[:.]/g, "-");
  const safeSlug = moduleSlug.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "module";
  return `certificates/${userId}/${safeSlug}-${stamp}.pdf`;
}

/** A question as the exam page may send it to the browser: no correct answer, no explanation. */
export type ExamQuestionPublic = Pick<
  Question,
  "id" | "lesson_id" | "question_en" | "question_ar" | "options_en" | "options_ar"
> & { lesson_title_en: string; lesson_title_ar: string | null };

export function toExamQuestionPublic(
  q: Question,
  lessonTitleEn: string,
  lessonTitleAr: string | null
): ExamQuestionPublic {
  return {
    id: q.id,
    lesson_id: q.lesson_id,
    question_en: q.question_en,
    question_ar: q.question_ar,
    options_en: q.options_en,
    options_ar: q.options_ar,
    lesson_title_en: lessonTitleEn,
    lesson_title_ar: lessonTitleAr,
  };
}
