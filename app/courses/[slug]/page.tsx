import { notFound, redirect } from "next/navigation";
import { getServerLocale } from "@/lib/i18n/server";
import { resolveModuleRedirect } from "@/lib/data/catalog";

/**
 * Legacy v2 route — now a server-side redirect to the v3 module URL.
 * /courses/<module-slug> -> /modules/<module-slug>
 * /courses/<lesson-slug> (e.g. /courses/sensation) -> the lesson inside
 * its module: /modules/<module-slug>?lesson=<lesson-slug>.
 * Unknown slugs still 404 (there is nothing to redirect to).
 */
export default async function CourseDetailRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { slug } = await params;
  const { lesson } = await searchParams;
  const locale = await getServerLocale();
  const prefix = locale === "ar" ? "/ar" : "";

  const target = await resolveModuleRedirect(slug, lesson ?? null);
  if (!target) {
    notFound();
  }

  const lessonQuery = target.lessonSlug
    ? `?lesson=${encodeURIComponent(target.lessonSlug)}`
    : "";
  redirect(`${prefix}/modules/${target.moduleSlug}${lessonQuery}`);
}
