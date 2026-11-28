import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  CategorySlug,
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
  lessonCount: number;
  totalDurationSec: number;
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

  // Also allow resolving by lesson slug when someone opens /product/sensation -> /courses/sensation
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

  if (activeLesson) {
    const queryClient = hasAccess ? createAdminSupabaseClient() : supabase;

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
      hasAccess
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
  };
}
