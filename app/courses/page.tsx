import { redirect } from "next/navigation";
import { getServerLocale } from "@/lib/i18n/server";

/**
 * Legacy v2 catalog route — the catalog now lives at /modules (v3).
 * Redirects instead of 404ing so old links keep working.
 */
export default async function CoursesListRedirectPage() {
  const locale = await getServerLocale();
  redirect(locale === "ar" ? "/ar/modules" : "/modules");
}
