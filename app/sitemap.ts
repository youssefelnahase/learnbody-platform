import type { MetadataRoute } from "next";
import { getPublicConfig } from "@/lib/env";
import { getCoursesList, getLearningPaths } from "@/lib/data/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { siteUrl } = getPublicConfig();
  const staticPaths = [
    "",
    "/courses",
    "/learning-paths",
    "/pricing",
    "/about",
    "/faq",
    "/terms",
    "/privacy",
    "/refund-policy",
    "/contact",
  ];

  const entries: MetadataRoute.Sitemap = [];

  for (const p of staticPaths) {
    entries.push({ url: `${siteUrl}${p || "/"}`, lastModified: new Date() });
    entries.push({ url: `${siteUrl}/ar${p}`, lastModified: new Date() });
  }

  try {
    const [courses, paths] = await Promise.all([getCoursesList(), getLearningPaths()]);
    for (const c of courses) {
      entries.push({ url: `${siteUrl}/courses/${c.slug}`, lastModified: new Date(c.updated_at) });
      entries.push({ url: `${siteUrl}/ar/courses/${c.slug}`, lastModified: new Date(c.updated_at) });
    }
    for (const lp of paths) {
      entries.push({ url: `${siteUrl}/learning-paths/${lp.slug}`, lastModified: new Date() });
      entries.push({ url: `${siteUrl}/ar/learning-paths/${lp.slug}`, lastModified: new Date() });
    }
  } catch {
    // Non-fatal during static analysis
  }

  return entries;
}
