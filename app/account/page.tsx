import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth-guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { AccountClient } from "@/components/AccountClient";
import type { Purchase } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "حسابي" : "My Account",
    alternates: buildAlternates("/account", locale),
  };
}

export default async function AccountPage() {
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  if (!user) {
    redirect(locale === "ar" ? "/ar/login?next=/account" : "/login?next=/account");
  }

  const admin = createAdminSupabaseClient();
  const [{ data: profile }, { data: purchases }, { data: progressRows }] = await Promise.all([
    admin.from("profiles").select("preferred_locale").eq("id", user.id).maybeSingle(),
    admin
      .from("purchases")
      .select("*")
      .eq("user_id", user.id)
      .order("purchased_at", { ascending: false }),
    admin
      .from("lesson_progress")
      .select("completed, questions_correct")
      .eq("user_id", user.id),
  ]);

  const courseIds = (purchases ?? [])
    .map((p) => p.course_id)
    .filter((id): id is string => Boolean(id));
  const { data: courseRows } =
    courseIds.length > 0
      ? await admin.from("courses").select("id, slug, title_en, title_ar").in("id", courseIds)
      : { data: [] };

  const courseMap = new Map((courseRows ?? []).map((c) => [c.id, c]));
  const enrichedPurchases = ((purchases ?? []) as Purchase[]).map((p) => {
    const c = p.course_id ? courseMap.get(p.course_id) : undefined;
    return {
      ...p,
      courseTitle:
        (locale === "ar" && c?.title_ar ? c.title_ar : c?.title_en) ?? "LearnBody Study Pack",
      courseSlug: c?.slug ?? null,
    };
  });

  const completedCount = (progressRows ?? []).filter((r) => r.completed).length;
  const correctCount = (progressRows ?? []).reduce((s, r) => s + (r.questions_correct || 0), 0);

  return (
    <AccountClient
      initialName={user.name}
      email={user.email}
      initialLocale={profile?.preferred_locale === "ar" ? "ar" : locale}
      purchases={enrichedPurchases}
      completedCount={completedCount}
      correctCount={correctCount}
    />
  );
}
