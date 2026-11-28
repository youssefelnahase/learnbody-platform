/**
 * LearnBody v3.0 §12 — free-access resolution (pure, no I/O).
 *
 * ONE shared helper for every place paid assets are gated. The rule:
 *
 *   - Each of lesson / subject (`modules` row) / module (`courses`
 *     row) carries an `access_level`: 'paid' | 'video_only' | 'full'.
 *   - The EFFECTIVE level for a lesson is the MOST permissive of the
 *     three: full > video_only > paid.
 *   - 'full' opens video + summary + MCQs + flashcards to everyone
 *     (no purchase row, no waitlist, no request) — this is the
 *     pre-existing "open a lesson to anyone" grant, now explicit.
 *   - 'video_only' opens only the video; summary / MCQs / flashcards
 *     stay behind the module purchase.
 *   - 'paid' keeps everything behind the purchase, except that the
 *     legacy `is_video_free` flag still makes the VIDEO free.
 *   - A module purchase (or admin) always opens the paid assets for
 *     that lesson, whatever the free level is — but it does NOT change
 *     the lesson's free level (a bought lesson is not shown as "Free").
 *
 * Callers: lib/data/catalog.ts (getCourseDetailBySlug,
 * getLessonQuestionsPage, getModuleExamPage), the lesson PDF route,
 * POST /api/exams/attempt, and CourseWorkspace (badges / locks).
 */
import type { AccessLevel } from "@/lib/types";

export const ACCESS_LEVELS: AccessLevel[] = ["paid", "video_only", "full"];

const ACCESS_RANK: Record<AccessLevel, number> = {
  paid: 0,
  video_only: 1,
  full: 2,
};

/** Anything unknown / missing / from before migration 007 is 'paid'. */
export function normalizeAccessLevel(
  value: unknown,
  legacyVideoFree = false
): AccessLevel {
  if (value === "paid" || value === "video_only" || value === "full") return value;
  return legacyVideoFree ? "video_only" : "paid";
}

/** The most permissive of the given levels (full > video_only > paid). */
export function mostPermissiveAccess(
  ...levels: Array<AccessLevel | unknown>
): AccessLevel {
  let best: AccessLevel = "paid";
  for (const level of levels) {
    const normalized = normalizeAccessLevel(level);
    if (ACCESS_RANK[normalized] > ACCESS_RANK[best]) best = normalized;
  }
  return best;
}

export interface LessonAccess {
  /** Effective free level: most permissive of lesson / subject / module. */
  level: AccessLevel;
  /** The video is open (free level is video_only/full, or the legacy flag). */
  videoFree: boolean;
  /** Summary + MCQs + flashcards are open: fully free OR purchased/admin. */
  paidAssetsFree: boolean;
  /** Alias of paidAssetsFree — the lesson's paid assets may be shown. */
  fullAccess: boolean;
  /** Effective level is 'full'. */
  isFullyFree: boolean;
  /** Effective level is 'video_only' (video open, paid assets locked). */
  isVideoOnlyFree: boolean;
}

export type AccessLevelSource = "lesson" | "subject" | "module" | null;

export function resolveLessonAccess(
  // DB rows may carry access_level as a plain string (or omit the
  // column entirely before migration 007) — hence `unknown`, not the
  // strict AccessLevel type; normalizeAccessLevel validates it.
  lesson: { access_level?: unknown; is_video_free?: boolean } | null | undefined,
  subject: { access_level?: unknown } | null | undefined,
  module: { access_level?: unknown } | null | undefined,
  hasPurchase = false
): LessonAccess {
  const lessonLevel = normalizeAccessLevel(
    lesson?.access_level,
    lesson?.is_video_free === true
  );
  const level = mostPermissiveAccess(
    lessonLevel,
    subject?.access_level,
    module?.access_level
  );
  const paidAssetsFree = level === "full" || hasPurchase;
  return {
    level,
    videoFree: level !== "paid" || lesson?.is_video_free === true,
    paidAssetsFree,
    fullAccess: paidAssetsFree,
    isFullyFree: level === "full",
    isVideoOnlyFree: level === "video_only",
  };
}

/**
 * Which row the effective free level comes from — for the admin note
 * ("Free via subject: Physiology"). The lesson itself wins ties; a
 * lesson that is 'paid' but inherits 'full'/'video_only' reports its
 * subject or module. Returns null when nothing is free.
 */
export function resolveFreeSource(
  lesson: { access_level?: unknown; is_video_free?: boolean } | null | undefined,
  subject: { access_level?: unknown; title_en?: string | null; title_ar?: string | null } | null | undefined,
  module: { access_level?: unknown; title_en?: string | null; title_ar?: string | null } | null | undefined
): { level: AccessLevel; source: AccessLevelSource; titleEn: string | null } {
  const lessonLevel = normalizeAccessLevel(
    lesson?.access_level,
    lesson?.is_video_free === true
  );
  const subjectLevel = normalizeAccessLevel(subject?.access_level);
  const moduleLevel = normalizeAccessLevel(module?.access_level);
  const candidates: Array<{
    level: AccessLevel;
    source: AccessLevelSource;
    titleEn: string | null;
  }> = [
    { level: lessonLevel, source: "lesson", titleEn: null },
    { level: subjectLevel, source: "subject", titleEn: subject?.title_en ?? null },
    { level: moduleLevel, source: "module", titleEn: module?.title_en ?? null },
  ];
  // Lesson wins ties (direct setting beats inheritance), then subject,
  // then module — the array order above is the tie-break.
  let best = candidates[0];
  for (const c of candidates.slice(1)) {
    if (ACCESS_RANK[c.level] > ACCESS_RANK[best.level]) best = c;
  }
  if (best.level === "paid") return { level: "paid", source: null, titleEn: null };
  return best;
}

/** A whole module is fully free (its final exam is open — §12 2c). */
export function isModuleFullyFree(
  module: { access_level?: unknown } | null | undefined
): boolean {
  return normalizeAccessLevel(module?.access_level) === "full";
}
