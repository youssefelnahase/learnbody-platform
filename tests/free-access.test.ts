import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import {
  isModuleFullyFree,
  mostPermissiveAccess,
  normalizeAccessLevel,
  resolveFreeSource,
  resolveLessonAccess,
} from "@/lib/access";
import type { AccessLevel } from "@/lib/types";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(repoRoot, rel), "utf8");
const migration007 = read("supabase/migrations/007_free_access.sql");
const catalog = read("lib/data/catalog.ts");
const pdfRoute = read("app/api/courses/[slug]/pdf/route.ts");
const examAttemptRoute = read("app/api/exams/attempt/route.ts");
const adminCoursesRoute = read("app/api/admin/courses/route.ts");
const adminLessonsRoute = read("app/api/admin/lessons/route.ts");
const workspace = read("components/CourseWorkspace.tsx");

const lesson = (over: Partial<{ access_level: AccessLevel; is_video_free: boolean }> = {}) => ({
  access_level: "paid" as AccessLevel,
  is_video_free: false,
  ...over,
});
const subject = (access_level: AccessLevel = "paid") => ({
  access_level,
  title_en: "Physiology",
});
const moduleRow = (access_level: AccessLevel = "paid") => ({
  access_level,
  title_en: "Central Nervous System",
});

describe("lib/access — normalize + most permissive", () => {
  it("defaults unknown / missing levels to paid", () => {
    expect(normalizeAccessLevel(undefined)).toBe("paid");
    expect(normalizeAccessLevel(null)).toBe("paid");
    expect(normalizeAccessLevel("free")).toBe("paid");
    expect(normalizeAccessLevel("")).toBe("paid");
  });

  it("keeps the legacy is_video_free flag as video_only", () => {
    expect(normalizeAccessLevel(undefined, true)).toBe("video_only");
    expect(normalizeAccessLevel("paid", true)).toBe("paid");
  });

  it("picks full > video_only > paid", () => {
    expect(mostPermissiveAccess("paid", "video_only")).toBe("video_only");
    expect(mostPermissiveAccess("video_only", "full")).toBe("full");
    expect(mostPermissiveAccess("paid", "paid")).toBe("paid");
    expect(mostPermissiveAccess("full", "paid", "video_only")).toBe("full");
  });
});

describe("resolveLessonAccess — inheritance across lesson / subject / module", () => {
  it("is paid everywhere when nothing is free and there is no purchase", () => {
    const a = resolveLessonAccess(lesson(), subject(), moduleRow(), false);
    expect(a.level).toBe("paid");
    expect(a.videoFree).toBe(false);
    expect(a.paidAssetsFree).toBe(false);
    expect(a.isFullyFree).toBe(false);
    expect(a.isVideoOnlyFree).toBe(false);
  });

  it("a video_only lesson opens the video but keeps paid assets locked", () => {
    const a = resolveLessonAccess(lesson({ access_level: "video_only" }), subject(), moduleRow(), false);
    expect(a.level).toBe("video_only");
    expect(a.videoFree).toBe(true);
    expect(a.paidAssetsFree).toBe(false);
    expect(a.isVideoOnlyFree).toBe(true);
  });

  it("a fully-free lesson opens everything with no purchase", () => {
    const a = resolveLessonAccess(lesson({ access_level: "full" }), subject(), moduleRow(), false);
    expect(a.level).toBe("full");
    expect(a.videoFree).toBe(true);
    expect(a.paidAssetsFree).toBe(true);
    expect(a.fullAccess).toBe(true);
    expect(a.isFullyFree).toBe(true);
  });

  it("a fully-free SUBJECT frees a paid lesson inside it", () => {
    const a = resolveLessonAccess(lesson(), subject("full"), moduleRow(), false);
    expect(a.level).toBe("full");
    expect(a.paidAssetsFree).toBe(true);
  });

  it("a fully-free MODULE frees a paid lesson inside it", () => {
    const a = resolveLessonAccess(lesson(), subject(), moduleRow("full"), false);
    expect(a.level).toBe("full");
    expect(a.paidAssetsFree).toBe(true);
  });

  it("a video_only subject frees only the video of a paid lesson", () => {
    const a = resolveLessonAccess(lesson(), subject("video_only"), moduleRow(), false);
    expect(a.level).toBe("video_only");
    expect(a.videoFree).toBe(true);
    expect(a.paidAssetsFree).toBe(false);
  });

  it("a video_only module is overridden by a fully-free lesson", () => {
    const a = resolveLessonAccess(lesson({ access_level: "full" }), subject(), moduleRow("video_only"), false);
    expect(a.level).toBe("full");
    expect(a.paidAssetsFree).toBe(true);
  });

  it("a purchase opens the paid assets but does NOT change the free level", () => {
    const a = resolveLessonAccess(lesson(), subject(), moduleRow(), true);
    expect(a.level).toBe("paid");
    expect(a.paidAssetsFree).toBe(true);
    expect(a.isFullyFree).toBe(false);
  });

  it("a purchase does not downgrade a video_only lesson's level", () => {
    const a = resolveLessonAccess(lesson({ access_level: "video_only" }), subject(), moduleRow(), true);
    expect(a.level).toBe("video_only");
    expect(a.paidAssetsFree).toBe(true);
  });

  it("the legacy is_video_free flag still makes the video free (level stays paid)", () => {
    const a = resolveLessonAccess(lesson({ is_video_free: true }), subject(), moduleRow(), false);
    expect(a.level).toBe("paid");
    expect(a.videoFree).toBe(true);
    expect(a.paidAssetsFree).toBe(false);
  });

  it("a missing access_level column plus the legacy flag resolves to video_only", () => {
    const a = resolveLessonAccess(
      { access_level: undefined, is_video_free: true } as never,
      subject(),
      moduleRow(),
      false
    );
    expect(a.level).toBe("video_only");
    expect(a.videoFree).toBe(true);
    expect(a.paidAssetsFree).toBe(false);
  });

  it("handles missing rows (pre-migration data without the column)", () => {
    const a = resolveLessonAccess(null, null, null, false);
    expect(a.level).toBe("paid");
    expect(a.paidAssetsFree).toBe(false);
    const b = resolveLessonAccess(
      { access_level: undefined, is_video_free: false } as never,
      { access_level: undefined } as never,
      { access_level: undefined } as never,
      false
    );
    expect(b.level).toBe("paid");
  });
});

describe("resolveFreeSource — where the free level comes from (admin note)", () => {
  it("reports the subject when a paid lesson inherits full from it", () => {
    const s = resolveFreeSource(lesson(), subject("full"), moduleRow());
    expect(s).toEqual({ level: "full", source: "subject", titleEn: "Physiology" });
  });

  it("reports the module when only the module is full", () => {
    const s = resolveFreeSource(lesson(), subject(), moduleRow("full"));
    expect(s).toEqual({ level: "full", source: "module", titleEn: "Central Nervous System" });
  });

  it("reports the lesson itself when it is the free one", () => {
    const s = resolveFreeSource(lesson({ access_level: "full" }), subject("full"), moduleRow("full"));
    expect(s.source).toBe("lesson");
    expect(s.level).toBe("full");
  });

  it("reports nothing when everything is paid", () => {
    const s = resolveFreeSource(lesson(), subject(), moduleRow());
    expect(s).toEqual({ level: "paid", source: null, titleEn: null });
  });

  it("a video_only subject is reported for a paid lesson", () => {
    const s = resolveFreeSource(lesson(), subject("video_only"), moduleRow());
    expect(s).toEqual({ level: "video_only", source: "subject", titleEn: "Physiology" });
  });
});

describe("isModuleFullyFree", () => {
  it("is true only for a full module", () => {
    expect(isModuleFullyFree(moduleRow("full"))).toBe(true);
    expect(isModuleFullyFree(moduleRow("video_only"))).toBe(false);
    expect(isModuleFullyFree(moduleRow("paid"))).toBe(false);
    expect(isModuleFullyFree(null)).toBe(false);
    expect(isModuleFullyFree({} as never)).toBe(false);
  });
});

describe("migration 007 (free access)", () => {
  it("adds access_level to lessons, modules and courses with the right values", () => {
    for (const table of ["public.lessons", "public.modules", "public.courses"]) {
      expect(migration007).toContain(`alter table ${table}`);
    }
    expect(migration007).toContain("add column if not exists access_level text not null default 'paid'");
    expect(migration007).toContain("check (access_level in ('paid', 'video_only', 'full'))");
    expect(migration007).toContain("lessons_access_level_check");
    expect(migration007).toContain("modules_access_level_check");
    expect(migration007).toContain("courses_access_level_check");
  });

  it("backfills video_only from is_video_free without touching the flag itself", () => {
    expect(migration007).toContain(
      "update public.lessons\n   set access_level = 'video_only'\n where is_video_free = true\n   and access_level = 'paid'"
    );
    expect(migration007).not.toMatch(/set is_video_free|drop column.*is_video_free/i);
  });

  it("is idempotent: only paid rows are backfilled, constraints guarded", () => {
    expect(migration007).toContain("if not exists (select 1 from pg_constraint");
    expect(migration007).toContain("and access_level = 'paid'");
  });
});

describe("catalog wiring — the helper is the single gate", () => {
  it("getCourseDetailBySlug resolves per-lesson access and gates assets on it", () => {
    expect(catalog).toContain("resolveLessonAccess");
    expect(catalog).toContain("activeLessonAccess");
    expect(catalog).toContain("lessonAccessById");
    expect(catalog).toContain("lessonPaidAccess");
  });

  it("getLessonQuestionsPage opens the whole bank for a fully-free lesson", () => {
    expect(catalog).toContain("isFullyFree");
    expect(catalog).toContain("accessLevel: lessonAccess.level");
  });

  it("getModuleExamPage opens a fully-free module's exam (90% gate unchanged)", () => {
    expect(catalog).toContain("isModuleFullyFree(course)");
    expect(catalog).toContain("isModuleFree");
  });
});

describe("PDF route + exam attempt respect fully-free access", () => {
  it("the PDF route resolves lesson access and lets anonymous visitors in when fully free", () => {
    expect(pdfRoute).toContain("resolveLessonAccess");
    expect(pdfRoute).toContain("getCurrentUser");
    expect(pdfRoute).not.toContain("requireUser()");
    expect(pdfRoute).toContain("paidAssetsFree");
  });

  it("the exam attempt route passes a fully-free module without a purchase", () => {
    expect(examAttemptRoute).toContain("isModuleFullyFree");
    expect(examAttemptRoute).toContain("access_level");
  });
});

describe("admin APIs accept access_level", () => {
  it("courses route: module create/patch + subject create/update accept it", () => {
    expect(adminCoursesRoute).toContain('access_level: accessLevelSchema.default("paid")');
    expect(adminCoursesRoute).toContain("access_level: subjectAccess.success");
    expect(adminCoursesRoute).toContain("patch.access_level = parsedAccess.data");
  });

  it("lessons route: lesson create/patch persist it", () => {
    expect(adminLessonsRoute).toContain('access_level: z.enum(["paid", "video_only", "full"]).default("paid")');
    expect(adminLessonsRoute).toContain("access_level: d.access_level");
    expect(adminLessonsRoute).toContain("...(d.access_level !== undefined ? { access_level: d.access_level } : {})");
  });
});

describe("display + i18n", () => {
  it("the workspace shows a Free badge in the outline and on the lesson", () => {
    expect(workspace).toContain("t.access.freeBadge");
    expect(workspace).toContain("lessonAccessById[lesson.id]");
    expect(workspace).toContain("lessonHasAccess");
  });

  it("EN and AR both carry the access strings with matching keys", () => {
    expect(Object.keys((en as Record<string, unknown>).access as object).sort()).toEqual(
      Object.keys((ar as Record<string, unknown>).access as object).sort()
    );
    const enAccess = (en as { access: Record<string, string> }).access;
    const arAccess = (ar as { access: Record<string, string> }).access;
    for (const key of Object.keys(enAccess)) {
      expect(enAccess[key].trim().length).toBeGreaterThan(0);
      expect(arAccess[key].trim().length).toBeGreaterThan(0);
    }
    expect(enAccess.fullyFree).toBe("Fully free");
    expect(arAccess.fullyFree).toBe("مجاني بالكامل");
    expect(enAccess.freeViaSubject).toContain("{name}");
    expect(arAccess.freeViaSubject).toContain("{name}");
  });
});

describe("no browser Supabase client in the §12 files", () => {
  it("none of the touched files creates a browser client", () => {
    for (const [name, content] of [
      ["lib/access.ts", read("lib/access.ts")],
      ["lib/data/catalog.ts", catalog],
      ["components/CourseWorkspace.tsx", workspace],
      ["app/api/courses/[slug]/pdf/route.ts", pdfRoute],
      ["app/api/exams/attempt/route.ts", examAttemptRoute],
      ["app/api/admin/courses/route.ts", adminCoursesRoute],
      ["app/api/admin/lessons/route.ts", adminLessonsRoute],
    ]) {
      expect(content, name).not.toContain("createBrowserSupabaseClient");
    }
  });
});
