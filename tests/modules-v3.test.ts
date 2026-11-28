import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migration004 = readFileSync(
  path.join(repoRoot, "supabase/migrations/004_modules_restructure.sql"),
  "utf8"
);

describe("v3 migration 004 (modules restructure)", () => {
  it("creates the CNS module published with no price set", () => {
    expect(migration004).toContain("'cns'");
    expect(migration004).toContain("'Central Nervous System'");
    expect(migration004).toContain("on conflict (slug) do nothing");
    expect(migration004).toContain("'published'");
  });

  it("creates the Physiology and Anatomy subjects under CNS", () => {
    expect(migration004).toContain("'Physiology'");
    expect(migration004).toContain("'فسيولوجيا'");
    expect(migration004).toContain("'Anatomy'");
    expect(migration004).toContain("'تشريح'");
  });

  it("moves Sensation into Physiology and retires the old course row", () => {
    expect(migration004).toContain("set module_id = v_phys_id");
    expect(migration004).toContain("where slug = 'sensation'");
    expect(migration004).toContain("set status = 'draft' where slug = 'sensation'");
  });

  it("grandfathers the paid test purchase and re-points learning paths", () => {
    expect(migration004).toContain("update public.purchases");
    expect(migration004).toContain("and status = 'paid'");
    // learning_paths.course_ids is json/jsonb, not a uuid[] array, so
    // step (f) must use jsonb operators — array_replace / "= ANY" fails
    // on it with error 42809. Guard against that regression here.
    expect(migration004).toContain("update public.learning_paths");
    expect(migration004).toContain("jsonb_array_elements(course_ids::jsonb)");
    expect(migration004).not.toContain("array_replace(course_ids");
  });

  it("drafts the coming_soon placeholders (except CNS)", () => {
    expect(migration004).toContain("where status = 'coming_soon'");
    expect(migration004).toContain("and slug <> 'cns'");
  });

  it("creates planned coming_soon lessons for CNS topics 2-15 and 16-25", () => {
    const physiologySlugs = [
      "action-potential",
      "synapse-neurotransmitters",
      "brain-signals-120-ms",
      "autonomic-nervous-system",
      "memory-formation-storage",
      "sleep-stages-importance",
      "pain-types-pathways",
      "neural-reflexes",
      "cns-vs-pns",
      "balance-vestibular-system",
      "vision-eye-to-brain",
      "hearing-how-we-hear",
      "smell-and-taste",
      "movement-idea-to-muscle",
    ];
    const anatomySlugs = [
      "heart-anatomy-60-seconds",
      "lungs-respiratory-system",
      "kidney-filtration-unit",
      "liver-body-factory",
      "brain-regions-functions",
      "spine-spinal-cord",
      "bones-joints-essentials",
      "digestive-system-food-journey",
      "major-blood-vessels",
      "main-body-muscles",
    ];
    for (const slug of [...physiologySlugs, ...anatomySlugs]) {
      expect(migration004).toContain(`'${slug}'`);
    }
    // 24 planned lessons (14 + 10); Sensation itself is moved, not duplicated:
    // no planned-lesson INSERT carries the 'sensation' slug.
    expect(migration004).not.toContain(", 'sensation',");
    expect(migration004).toContain("'coming_soon'");
  });

  it("never invents a module price", () => {
    // The only price in the file is the explicit 0 = "not set yet".
    expect(migration004).toMatch(/price_egp,\s*status\)/);
    expect(migration004).toContain("0,            -- 0 = price not set yet");
  });
});

describe("v3 i18n (module / subject strings)", () => {
  it("keeps the module section aligned between EN and AR", () => {
    const enModule = (en as unknown as Record<string, Record<string, string>>).module;
    const arModule = (ar as unknown as Record<string, Record<string, string>>).module;
    expect(Object.keys(arModule).sort()).toEqual(Object.keys(enModule).sort());
    expect(enModule.buyModule).toBe("Buy module");
    expect(arModule.underPreparation).toBe("قيد التجهيز");
    expect(enModule.subject).toBe("Subject");
    expect(arModule.subject).toBe("المادة");
  });

  it("renames Courses to Modules in the nav", () => {
    expect((en as { nav: { courses: string } }).nav.courses).toBe("Modules");
    expect((ar as { nav: { courses: string } }).nav.courses).toBe("الموديولات");
  });
});
