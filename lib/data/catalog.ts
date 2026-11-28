import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { buildExamSet, examGate, toExamQuestionPublic, type ExamQuestionPublic } from "@/lib/exam";
import { isModuleFullyFree, resolveLessonAccess, type LessonAccess } from "@/lib/access";
import type {
  CategorySlug,
  Certificate,
  Course,
  CourseReview,
  Flashcard,
  LearningPath,
  Lesson,
  LessonAsset,
  LessonProgress,
  Module,
  Question,
} from "@/lib/types";

export interface CourseCardData extends Course {
  /** v3: number of subjects (modules-table rows) inside this module. */
  subjectCount: number;
  lessonCount: number;
  totalDurationSec: number;
}

/**
 * Resolve a legacy /courses/<slug> URL to its v3 /modules/<slug> target.
 * The slug may be a module slug (courses.slug) or a lesson slug
 * (lessons.slug) — a lesson slug resolves to its module, with the lesson
 * carried along so the visitor lands on that lesson inside the module.
 * Returns null when nothing matches (the caller then 404s).
 */
export async function resolveModuleRedirect(
  slug: string,
  requestedLessonSlug?: string | null
): Promise<{ moduleSlug: string; lessonSlug: string | null } | null> {
  const supabase = await createServerSupabaseClient();

  const { data: courseRow } = await supabase
    .from("courses")
    .select("slug")
    .eq("slug", slug)
    .in("status", ["published", "coming_soon"])
    .maybeSingle();
  if (courseRow) {
    return { moduleSlug: courseRow.slug as string, lessonSlug: requestedLessonSlug ?? null };
  }

  // Lesson slug (e.g. /courses/sensation) -> its subject -> its module.
  const { data: lessonMatch } = await supabase
    .from("lessons")
    .select("slug, module_id")
    .eq("slug", slug)
    .maybeSingle();
  if (lessonMatch) {
    const { data: mod } = await supabase
      .from("modules")
      .select("course_id")
      .eq("id", lessonMatch.module_id)
      .maybeSingle();
    if (mod) {
      const { data: course } = await supabase
        .from("courses")
        .select("slug")
        .eq("id", mod.course_id)
        .in("status", ["published", "coming_soon"])
        .maybeSingle();
      if (course) {
        return {
          moduleSlug: course.slug as string,
          lessonSlug: (lessonMatch.slug as string) ?? null,
        };
      }
    }
  }

  return null;
}

export interface CourseDetailData {
  course: Course;
  modules: Array<
    Module & {
      lessons: Lesson[];
    }
  >;
  activeLesson: Lesson | null;
  lessonAsset: LessonAsset | null;
  questions: Question[];
  flashcards: Flashcard[];
  hasAccess: boolean;
  isWishlisted: boolean;
  reviews: CourseReview[];
  progressByLesson: Record<string, LessonProgress>;
  /** v3 Phase 2: total questions in the active lesson's bank (all rows, not just the free preview). */
  questionCount: number;
  /** v3 §12 — effective free access for the ACTIVE lesson (most
   * permissive of lesson / subject / module, plus the purchase). */
  activeLessonAccess: LessonAccess;
  /** v3 §12 — effective free access per lesson id (for the outline badges). */
  lessonAccessById: Record<string, LessonAccess>;
}

/** v3 Phase 2 — data for a lesson's standalone questions page. */
export interface LessonQuestionsData {
  course: Course;
  subject: Module;
  lesson: Lesson;
  /** Questions the visitor may see: all of them for module owners, only the free-preview ones otherwise. */
  questions: Question[];
  /** Total questions in the bank (owners see all of these; others see the preview subset). */
  totalCount: number;
  hasAccess: boolean;
  progress: LessonProgress | null;
  /** v3 §12 — effective free level for this lesson; 'full' means the
   * whole bank is open to everyone (hasAccess is then true too). */
  accessLevel: "paid" | "video_only" | "full";
  isFullyFree: boolean;
}

/**
 * Load a lesson's questions page: module + subject + lesson by slugs,
 * the lesson's questions ordered by sort_order, and the access check
 * (owners of the module see everything; everyone else sees only the
 * is_free_preview questions). Returns null when the module or lesson
 * does not exist / is not visible to this visitor.
 */
export async function getLessonQuestionsPage(
  moduleSlug: string,
  lessonSlug: string,
  userId: string | null,
  isAdmin: boolean
): Promise<LessonQuestionsData | null> {
  const supabase = isAdmin ? createAdminSupabaseClient() : await createServerSupabaseClient();

  let courseQuery = supabase.from("courses").select("*").eq("slug", moduleSlug);
  if (!isAdmin) {
    courseQuery = courseQuery.in("status", ["published", "coming_soon"]);
  }
  const { data: courseRow } = await courseQuery.maybeSingle();
  const course = courseRow as Course | null;
  if (!course) return null;

  const { data: subjectsRaw } = await supabase
    .from("modules")
    .select("*")
    .eq("course_id", course.id)
    .order("sort_order", { ascending: true });
  const subjects = (subjectsRaw ?? []) as Module[];
  const subjectIds = subjects.map((s) => s.id);
  if (subjectIds.length === 0) return null;

  let lessonsQ = supabase
    .from("lessons")
    .select("*")
    .in("module_id", subjectIds)
    .eq("slug", lessonSlug);
  if (!isAdmin) {
    lessonsQ = lessonsQ.in("status", ["published", "coming_soon"]);
  }
  const { data: lessonRow } = await lessonsQ.maybeSingle();
  const lesson = lessonRow as Lesson | null;
  if (!lesson) return null;
  const subject = subjects.find((s) => s.id === lesson.module_id) ?? subjects[0];

  let hasAccess = isAdmin;
  let progress: LessonProgress | null = null;
  if (userId) {
    const adminClient = createAdminSupabaseClient();
    const [{ data: purchaseRows }, { data: progressRow }] = await Promise.all([
      adminClient
        .from("purchases")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["paid", "manual_grant"])
        .or(`course_id.eq.${course.id},lesson_id.eq.${lesson.id}`),
      adminClient
        .from("lesson_progress")
        .select("*")
        .eq("user_id", userId)
        .eq("lesson_id", lesson.id)
        .maybeSingle(),
    ]);
    if ((purchaseRows ?? []).length > 0) hasAccess = true;
    progress = (progressRow as LessonProgress | null) ?? null;
  }

  // v3 §12 — a fully-free lesson (itself, its subject or its module)
  // shows ALL questions to everyone, purchase or not.
  const lessonAccess = resolveLessonAccess(lesson, subject, course, hasAccess);
  hasAccess = lessonAccess.paidAssetsFree;

  const queryClient = hasAccess ? createAdminSupabaseClient() : supabase;
  const { data: qRows } = await queryClient
    .from("questions")
    .select("*")
    .eq("lesson_id", lesson.id)
    .order("sort_order", { ascending: true });

  const allQuestions = (qRows ?? []).map((q) => ({
    ...(q as Question),
    options_en: Array.isArray(q.options_en) ? q.options_en : [],
    options_ar: Array.isArray(q.options_ar) ? q.options_ar : null,
  }));
  const visibleQuestions = hasAccess
    ? allQuestions
    : allQuestions.filter((q) => q.is_free_preview);

  return {
    course: {
      ...course,
      learning_outcomes_en: Array.isArray(course.learning_outcomes_en)
        ? course.learning_outcomes_en
        : [],
      learning_outcomes_ar: Array.isArray(course.learning_outcomes_ar)
        ? course.learning_outcomes_ar
        : [],
    },
    subject,
    lesson,
    questions: visibleQuestions,
    totalCount: allQuestions.length,
    hasAccess,
    progress,
    accessLevel: lessonAccess.level,
    isFullyFree: lessonAccess.isFullyFree,
  };
}

/** v3 Phase 3 — data for a module's final-exam page. */
export interface ModuleExamData {
  course: Course;
  /** Published lessons in the module (subjects flattened, in order). */
  lessons: Lesson[];
  /** The 90% gate, computed from lesson_progress.completed flags. */
  gate: ReturnType<typeof examGate>;
  hasAccess: boolean;
  /** The student's certificate for this module, if they already passed. */
  certificate: Certificate | null;
  /** The exam set: shuffled, capped at the module's exam_question_count. */
  examQuestions: ExamQuestionPublic[];
  /** Total questions in the whole module bank (all published lessons). */
  bankSize: number;
  /** The module's pass mark (default 75). */
  passPct: number;
  /** v3 §12 — the module itself is fully free, so its final exam is
   * open to everyone (the 90% completion gate still applies). */
  isModuleFree: boolean;
}

/**
 * Load a module's final exam: module + its published lessons, the
 * whole question bank across those lessons, the 90% completion gate,
 * the ownership check, and any certificate already earned. Returns
 * null when the module does not exist / is not visible to this visitor.
 *
 * The exam questions sent to the browser carry NO correct answer and
 * NO explanation (see toExamQuestionPublic) — the review comes back
 * from POST /api/exams/attempt after the server scores it.
 */
export async function getModuleExamPage(
  moduleSlug: string,
  userId: string | null,
  isAdmin: boolean
): Promise<ModuleExamData | null> {
  const supabase = isAdmin ? createAdminSupabaseClient() : await createServerSupabaseClient();

  let courseQuery = supabase.from("courses").select("*").eq("slug", moduleSlug);
  if (!isAdmin) {
    courseQuery = courseQuery.in("status", ["published", "coming_soon"]);
  }
  const { data: courseRow } = await courseQuery.maybeSingle();
  const course = courseRow as Course | null;
  if (!course) return null;

  const { data: subjectsRaw } = await supabase
    .from("modules")
    .select("*")
    .eq("course_id", course.id)
    .order("sort_order", { ascending: true });
  const subjects = (subjectsRaw ?? []) as Module[];
  const subjectIds = subjects.map((s) => s.id);
  if (subjectIds.length === 0) {
    return {
      course,
      lessons: [],
      gate: examGate(0, 0),
      // v3 §12 — a fully-free module's exam is open even without a purchase.
      hasAccess: isAdmin || isModuleFullyFree(course),
      certificate: null,
      examQuestions: [],
      bankSize: 0,
      passPct: course.exam_pass_pct ?? 75,
      isModuleFree: isModuleFullyFree(course),
    };
  }

  let lessonsQ = supabase
    .from("lessons")
    .select("*")
    .in("module_id", subjectIds)
    .order("sort_order", { ascending: true });
  if (!isAdmin) {
    lessonsQ = lessonsQ.eq("status", "published");
  }
  const { data: lessonRows } = await lessonsQ;
  const lessons = (lessonRows ?? []) as Lesson[];

  let hasAccess = isAdmin;
  let completedCount = 0;
  let certificate: Certificate | null = null;
  // v3 §12 — a fully-free module's exam is open without a purchase
  // (the 90% completion gate below still applies).
  const isModuleFree = isModuleFullyFree(course);
  if (isModuleFree) hasAccess = true;
  if (userId) {
    const adminClient = createAdminSupabaseClient();
    const [{ data: purchaseRows }, { data: progressRows }, certRes] = await Promise.all([
      adminClient
        .from("purchases")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["paid", "manual_grant"])
        .eq("course_id", course.id),
      lessons.length > 0
        ? adminClient
            .from("lesson_progress")
            .select("lesson_id, completed")
            .eq("user_id", userId)
            .in(
              "lesson_id",
              lessons.map((l) => l.id)
            )
        : Promise.resolve({ data: [] as Array<{ lesson_id: string; completed: boolean }> }),
      // Migration 006 may not be applied yet on a fresh checkout — a
      // missing table returns an error here, not a throw; treat it as
      // "no certificate yet" so the page still renders.
      adminClient
        .from("certificates")
        .select("*")
        .eq("user_id", userId)
        .eq("module_id", course.id)
        .maybeSingle(),
    ]);
    if ((purchaseRows ?? []).length > 0) hasAccess = true;
    completedCount = ((progressRows ?? []) as Array<{ completed: boolean }>).filter(
      (p) => p.completed
    ).length;
    certificate = certRes.error ? null : ((certRes.data as Certificate | null) ?? null);
  }

  const gate = examGate(completedCount, lessons.length);

  // The exam set is built only for owners (and only when the gate is
  // open); everyone else gets an empty set and the page shows the
  // locked state instead.
  let examQuestions: ExamQuestionPublic[] = [];
  let bankSize = 0;
  if (hasAccess && gate.unlocked && lessons.length > 0) {
    const adminClient = createAdminSupabaseClient();
    const { data: qRows } = await adminClient
      .from("questions")
      .select("*")
      .in(
        "lesson_id",
        lessons.map((l) => l.id)
      )
      .order("sort_order", { ascending: true });
    const bank = (qRows ?? []).map((q) => ({
      ...(q as Question),
      options_en: Array.isArray(q.options_en) ? q.options_en : [],
      options_ar: Array.isArray(q.options_ar) ? q.options_ar : null,
    }));
    bankSize = bank.length;
    const lessonById = new Map(lessons.map((l) => [l.id, l]));
    examQuestions = buildExamSet(bank, course.exam_question_count ?? null).map((q) => {
      const lesson = lessonById.get(q.lesson_id);
      return toExamQuestionPublic(q, lesson?.title_en ?? "", lesson?.title_ar ?? null);
    });
  }

  return {
    course: {
      ...course,
      learning_outcomes_en: Array.isArray(course.learning_outcomes_en)
        ? course.learning_outcomes_en
        : [],
      learning_outcomes_ar: Array.isArray(course.learning_outcomes_ar)
        ? course.learning_outcomes_ar
        : [],
    },
    lessons,
    gate,
    hasAccess,
    certificate,
    examQuestions,
    bankSize,
    passPct: course.exam_pass_pct ?? 75,
    isModuleFree,
  };
}

export async function getPublicSettings(): Promise<{
  defaultPriceEgp: number;
  paymentsEnabled: boolean;
  blogUrl: string;
  vodafoneCashNumber: string;
  instapayNumber: string;
}> {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("site_settings")
    .select("key, value")
    .in("key", [
      "default_price_egp",
      "payments_enabled",
      "blog_url",
      "vodafone_cash_number",
      "instapay_number",
    ]);

  const map = new Map<string, unknown>();
  for (const row of data ?? []) {
    map.set(row.key, row.value);
  }

  // PLACEHOLDER numbers — clearly fake. The owner must replace them in
  // /admin/settings with the real Vodafone Cash / InstaPay numbers before
  // buyers are sent here.
  const vodafoneCashNumber =
    typeof map.get("vodafone_cash_number") === "string" &&
    String(map.get("vodafone_cash_number")).trim().length > 0
      ? String(map.get("vodafone_cash_number"))
      : "01000000000";
  const instapayNumber =
    typeof map.get("instapay_number") === "string" &&
    String(map.get("instapay_number")).trim().length > 0
      ? String(map.get("instapay_number"))
      : "01000000000";

  return {
    defaultPriceEgp: Number(map.get("default_price_egp")) || 75,
    paymentsEnabled: Boolean(map.get("payments_enabled") === true),
    blogUrl: typeof map.get("blog_url") === "string" ? String(map.get("blog_url")) : "https://blog.elnahas.pp.ua",
    vodafoneCashNumber,
    instapayNumber,
  };
}

export async function getCoursesList(options?: {
  category?: CategorySlug | "all";
  query?: string;
  includeAdminDrafts?: boolean;
}): Promise<CourseCardData[]> {
  const supabase = options?.includeAdminDrafts
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  let q = supabase.from("courses").select("*").order("created_at", { ascending: true });

  if (!options?.includeAdminDrafts) {
    q = q.in("status", ["published", "coming_soon"]);
  }

  if (options?.category && options.category !== "all") {
    q = q.eq("category", options.category);
  }

  const { data: courses } = await q;
  const courseList = (courses ?? []) as Course[];

  if (courseList.length === 0) return [];

  const courseIds = courseList.map((c) => c.id);
  const { data: modules } = await supabase
    .from("modules")
    .select("id, course_id")
    .in("course_id", courseIds);

  // v3: how many subjects each module has (shown on the module card).
  const subjectCountByCourse = new Map<string, number>();
  for (const m of modules ?? []) {
    subjectCountByCourse.set(m.course_id, (subjectCountByCourse.get(m.course_id) ?? 0) + 1);
  }

  const moduleIds = (modules ?? []).map((m) => m.id);
  const lessonsByCourse = new Map<string, Array<{ duration: number }>>();

  if (moduleIds.length > 0) {
    const { data: lessons } = await supabase
      .from("lessons")
      .select("module_id, video_duration_sec, status")
      .in("module_id", moduleIds);

    const moduleCourseMap = new Map((modules ?? []).map((m) => [m.id, m.course_id]));
    for (const l of lessons ?? []) {
      const cId = moduleCourseMap.get(l.module_id);
      if (!cId) continue;
      if (!options?.includeAdminDrafts && !["published", "coming_soon"].includes(l.status)) {
        continue;
      }
      const list = lessonsByCourse.get(cId) ?? [];
      list.push({ duration: l.video_duration_sec || 60 });
      lessonsByCourse.set(cId, list);
    }
  }

  let mapped: CourseCardData[] = courseList.map((c) => {
    const list = lessonsByCourse.get(c.id) ?? [];
    return {
      ...c,
      learning_outcomes_en: Array.isArray(c.learning_outcomes_en) ? c.learning_outcomes_en : [],
      learning_outcomes_ar: Array.isArray(c.learning_outcomes_ar) ? c.learning_outcomes_ar : [],
      lessonCount: Math.max(1, list.length),
      subjectCount: subjectCountByCourse.get(c.id) ?? 0,
      totalDurationSec: list.reduce((sum, item) => sum + item.duration, 0) || 60,
    };
  });

  if (options?.query && options.query.trim().length > 0) {
    const needle = options.query.trim().toLowerCase();
    mapped = mapped.filter(
      (c) =>
        c.title_en.toLowerCase().includes(needle) ||
        (c.title_ar ?? "").toLowerCase().includes(needle) ||
        c.description_en.toLowerCase().includes(needle) ||
        (c.description_ar ?? "").toLowerCase().includes(needle) ||
        c.category.toLowerCase().includes(needle)
    );
  }

  // Prioritize published courses first, then coming_soon
  mapped.sort((a, b) => {
    const rank = (s: string) => (s === "published" ? 0 : s === "in_review" ? 1 : s === "draft" ? 2 : 3);
    return rank(a.status) - rank(b.status);
  });

  return mapped;
}

export async function getLearningPaths(includeDrafts = false): Promise<LearningPath[]> {
  const supabase = includeDrafts ? createAdminSupabaseClient() : await createServerSupabaseClient();
  let q = supabase.from("learning_paths").select("*").order("sort_order", { ascending: true });
  if (!includeDrafts) {
    q = q.in("status", ["published", "coming_soon"]);
  }

  let courseQuery = supabase.from("courses").select("id");
  if (!includeDrafts) {
    courseQuery = courseQuery.in("status", ["published", "coming_soon"]);
  }

  const [{ data }, { data: visibleCourses }] = await Promise.all([q, courseQuery]);
  const visibleIds = new Set((visibleCourses ?? []).map((c) => c.id));

  return (data ?? []).map((row) => {
    const rawIds = Array.isArray(row.course_ids) ? (row.course_ids as string[]) : [];
    // Always filter by the visible catalog — drafts must never leak into a
    // public path, even if the visible-courses lookup comes back empty.
    const filteredIds = rawIds.filter((id) => visibleIds.has(id));
    return {
      ...(row as LearningPath),
      course_ids: filteredIds,
    };
  });
}

export async function getPublishedPlayableCourseSlug(): Promise<string | null> {
  const admin = createAdminSupabaseClient();
  const { data: lessons } = await admin
    .from("lessons")
    .select("module_id, r2_video_key, modules!inner(course_id)")
    .eq("status", "published")
    .not("r2_video_key", "is", null)
    .limit(10);

  if (!lessons || lessons.length === 0) return null;

  const courseIds = lessons
    .map((l) => (l as { modules?: { course_id?: string } }).modules?.course_id)
    .filter((id): id is string => Boolean(id));
  if (courseIds.length === 0) return null;

  const { data: publishedCourse } = await admin
    .from("courses")
    .select("slug")
    .in("id", courseIds)
    .eq("status", "published")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return publishedCourse?.slug ?? null;
}

export async function getCourseDetailBySlug(
  slug: string,
  userId: string | null,
  isAdmin: boolean,
  requestedLessonSlug?: string
): Promise<CourseDetailData | null> {
  const supabase = isAdmin ? createAdminSupabaseClient() : await createServerSupabaseClient();

  let courseQuery = supabase.from("courses").select("*").eq("slug", slug);
  if (!isAdmin) {
    courseQuery = courseQuery.in("status", ["published", "coming_soon"]);
  }
  const { data: courseRow } = await courseQuery.maybeSingle();

  let course = courseRow as Course | null;

  // Also allow resolving by lesson slug when someone opens /product/sensation -> /modules/sensation
  if (!course) {
    const { data: lessonMatch } = await supabase
      .from("lessons")
      .select("module_id")
      .eq("slug", slug)
      .maybeSingle();
    if (lessonMatch) {
      const { data: mod } = await supabase
        .from("modules")
        .select("course_id")
        .eq("id", lessonMatch.module_id)
        .maybeSingle();
      if (mod) {
        let fallbackCourseQuery = supabase.from("courses").select("*").eq("id", mod.course_id);
        if (!isAdmin) {
          fallbackCourseQuery = fallbackCourseQuery.in("status", ["published", "coming_soon"]);
        }
        const { data: fallbackCourse } = await fallbackCourseQuery.maybeSingle();
        course = (fallbackCourse as Course | null) ?? null;
      }
    }
  }

  if (!course) return null;

  const { data: modulesRaw } = await supabase
    .from("modules")
    .select("*")
    .eq("course_id", course.id)
    .order("sort_order", { ascending: true });

  const moduleList = (modulesRaw ?? []) as Module[];
  const moduleIds = moduleList.map((m) => m.id);

  let lessonsRaw: Lesson[] = [];
  if (moduleIds.length > 0) {
    let lessonsQ = supabase
      .from("lessons")
      .select("*")
      .in("module_id", moduleIds)
      .order("sort_order", { ascending: true });
    if (!isAdmin) {
      lessonsQ = lessonsQ.in("status", ["published", "coming_soon"]);
    }
    const { data } = await lessonsQ;
    lessonsRaw = (data ?? []) as Lesson[];
  }

  const modules = moduleList.map((m) => ({
    ...m,
    lessons: lessonsRaw.filter((l) => l.module_id === m.id),
  }));

  const allLessons = modules.flatMap((m) => m.lessons);
  const activeLesson =
    (requestedLessonSlug
      ? allLessons.find((l) => l.slug === requestedLessonSlug)
      : undefined) ??
    allLessons[0] ??
    null;

  // Check purchase / access
  let hasAccess = isAdmin;
  let isWishlisted = false;
  const progressByLesson: Record<string, LessonProgress> = {};

  if (userId) {
    const adminClient = createAdminSupabaseClient();
    const [{ data: purchaseRows }, { data: wishlistRow }, { data: progressRows }] = await Promise.all([
      adminClient
        .from("purchases")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["paid", "manual_grant"])
        .or(
          activeLesson
            ? `course_id.eq.${course.id},lesson_id.eq.${activeLesson.id}`
            : `course_id.eq.${course.id}`
        ),
      adminClient
        .from("wishlists")
        .select("id")
        .eq("user_id", userId)
        .eq("course_id", course.id)
        .maybeSingle(),
      adminClient.from("lesson_progress").select("*").eq("user_id", userId).eq("course_id", course.id),
    ]);

    if ((purchaseRows ?? []).length > 0) {
      hasAccess = true;
    }
    isWishlisted = Boolean(wishlistRow);
    for (const p of (progressRows ?? []) as LessonProgress[]) {
      progressByLesson[p.lesson_id] = p;
    }
  }

  let lessonAsset: LessonAsset | null = null;
  let questions: Question[] = [];
  let flashcards: Flashcard[] = [];

  // v3 §12 — effective free access per lesson (most permissive of
  // lesson / subject / module). The ACTIVE lesson's paid assets are
  // open when it is fully free OR the module is owned (or admin) —
  // so a fully-free lesson returns its summary asset + questions +
  // flashcards even for anonymous / logged-out visitors.
  const subjectById = new Map(moduleList.map((m) => [m.id, m]));
  const lessonAccessById: Record<string, LessonAccess> = {};
  for (const l of allLessons) {
    lessonAccessById[l.id] = resolveLessonAccess(
      l,
      subjectById.get(l.module_id),
      course,
      hasAccess
    );
  }
  const activeLessonAccess: LessonAccess = activeLesson
    ? (lessonAccessById[activeLesson.id] ?? resolveLessonAccess(activeLesson, null, course, hasAccess))
    : resolveLessonAccess(null, null, course, hasAccess);
  const lessonPaidAccess = activeLessonAccess.paidAssetsFree;

  if (activeLesson) {
    const queryClient = lessonPaidAccess ? createAdminSupabaseClient() : supabase;

    const [{ data: qRows }, { data: fcRows }, assetRes] = await Promise.all([
      queryClient
        .from("questions")
        .select("*")
        .eq("lesson_id", activeLesson.id)
        .order("sort_order", { ascending: true }),
      queryClient
        .from("flashcards")
        .select("*")
        .eq("lesson_id", activeLesson.id)
        .order("sort_order", { ascending: true }),
      lessonPaidAccess
        ? createAdminSupabaseClient()
            .from("lesson_assets")
            .select("*")
            .eq("lesson_id", activeLesson.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    questions = (qRows ?? []).map((q) => ({
      ...(q as Question),
      options_en: Array.isArray(q.options_en) ? q.options_en : [],
      options_ar: Array.isArray(q.options_ar) ? q.options_ar : null,
    }));
    flashcards = (fcRows ?? []) as Flashcard[];
    if (assetRes.data) {
      lessonAsset = {
        ...(assetRes.data as LessonAsset),
        summary_points_en: Array.isArray(assetRes.data.summary_points_en)
          ? assetRes.data.summary_points_en
          : [],
        summary_points_ar: Array.isArray(assetRes.data.summary_points_ar)
          ? assetRes.data.summary_points_ar
          : [],
      };
    }
  }

  const { data: reviewRows } = await supabase
    .from("course_reviews")
    .select("*")
    .eq("course_id", course.id)
    .eq("is_approved", true)
    .order("created_at", { ascending: false });

  return {
    course: {
      ...course,
      learning_outcomes_en: Array.isArray(course.learning_outcomes_en)
        ? course.learning_outcomes_en
        : [],
      learning_outcomes_ar: Array.isArray(course.learning_outcomes_ar)
        ? course.learning_outcomes_ar
        : [],
    },
    modules,
    activeLesson,
    lessonAsset,
    questions,
    flashcards,
    hasAccess,
    isWishlisted,
    reviews: (reviewRows ?? []) as CourseReview[],
    progressByLesson,
    questionCount: questions.length,
    activeLessonAccess,
    lessonAccessById,
  };
}
