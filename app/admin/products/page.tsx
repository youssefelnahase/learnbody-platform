import { redirect } from "next/navigation";

/**
 * §14 — the Products page only duplicated the price/status editing that
 * now lives in the module builder (/admin/modules/[id]). It is removed
 * from the navigation; this redirect keeps old bookmarks working instead
 * of 404ing.
 */
export default function AdminProductsRedirect() {
  redirect("/admin/courses");
}
