import { beforeEach, describe, expect, it, vi } from "vitest";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveModuleRedirect } from "@/lib/data/catalog";

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}));

type Row = Record<string, unknown> | null;
let handler: (table: string, filters: Array<[string, unknown]>) => Row;

function makeBuilder(table: string) {
  const filters: Array<[string, unknown]> = [];
  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      filters.push([col, val]);
      return builder;
    },
    in: (col: string, vals: unknown) => {
      filters.push([col, vals]);
      return builder;
    },
    maybeSingle: async () => ({ data: handler(table, filters) }),
  };
  return builder;
}

beforeEach(() => {
  handler = () => null;
  vi.mocked(createServerSupabaseClient).mockResolvedValue({
    from: (table: string) => makeBuilder(table),
  } as never);
});

describe("resolveModuleRedirect (legacy /courses/<slug> -> /modules/<slug>)", () => {
  it("resolves a module slug directly", async () => {
    handler = (table, filters) => {
      if (table === "courses" && filters.some(([c, v]) => c === "slug" && v === "cns")) {
        return { slug: "cns" };
      }
      return null;
    };
    await expect(resolveModuleRedirect("cns")).resolves.toEqual({
      moduleSlug: "cns",
      lessonSlug: null,
    });
  });

  it("resolves a lesson slug (e.g. sensation) to its module + lesson", async () => {
    handler = (table, filters) => {
      if (table === "courses" && filters.some(([c, v]) => c === "slug" && v === "sensation")) {
        return null; // no course row with this slug
      }
      if (table === "lessons") return { slug: "sensation", module_id: "subject-phys" };
      if (table === "modules") return { course_id: "module-cns" };
      if (table === "courses" && filters.some(([c, v]) => c === "id" && v === "module-cns")) {
        return { slug: "cns" };
      }
      return null;
    };
    await expect(resolveModuleRedirect("sensation")).resolves.toEqual({
      moduleSlug: "cns",
      lessonSlug: "sensation",
    });
  });

  it("carries an explicit ?lesson= param through for a module slug", async () => {
    handler = (table) => (table === "courses" ? { slug: "cns" } : null);
    await expect(resolveModuleRedirect("cns", "sensation")).resolves.toEqual({
      moduleSlug: "cns",
      lessonSlug: "sensation",
    });
  });

  it("returns null for an unknown slug (caller 404s)", async () => {
    await expect(resolveModuleRedirect("no-such-thing")).resolves.toBeNull();
  });
});
