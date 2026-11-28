import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Award, ArrowLeft, Lock } from "lucide-react";
import { getServerLocale, buildAlternates } from "@/lib/i18n/server";
import { getDictionary, pickLocalized } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth-guards";
import { getModuleExamPage } from "@/lib/data/catalog";
import { FinalExamQuiz } from "@/components/FinalExamQuiz";
import { CertificateDownloadButton } from "@/components/CertificateDownloadButton";

/**
 * v3 Phase 3 — module final exam page: /modules/<module-slug>/exam
 *
 * Exam mode only (no feedback while answering; result after submit).
 * The page opens only for module owners who completed >= 90% of the
 * module's lessons; everyone else sees the locked state with how many
 * lessons remain. The exam set is built server-side from ALL lessons'
 * banks, shuffled and capped at the module's exam_question_count.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  const t = getDictionary(locale);
  const data = await getModuleExamPage(slug, user?.id ?? null, Boolean(user?.role));

  if (!data) {
    return { title: t.exam.title };
  }

  const moduleTitle =
    locale === "ar" && data.course.title_ar ? data.course.title_ar : data.course.title_en;
  return {
    title: `${t.exam.title} — ${moduleTitle}`,
    description: `${t.exam.title}: ${moduleTitle}`,
    alternates: buildAlternates(`/modules/${slug}/exam`, locale),
  };
}

export default async function ModuleExamPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [locale, user] = await Promise.all([getServerLocale(), getCurrentUser()]);
  const t = getDictionary(locale);
  const prefix = locale === "ar" ? "/ar" : "";

  if (!user) {
    redirect(
      locale === "ar" ? `/ar/login?next=/modules/${slug}/exam` : `/login?next=/modules/${slug}/exam`
    );
  }

  const data = await getModuleExamPage(slug, user.id, Boolean(user.role));

  if (!data) {
    notFound();
  }

  const moduleTitle = pickLocalized(locale, data.course.title_en, data.course.title_ar).text;
  const backHref = `/modules/${data.course.slug}`;
  const gate = data.gate;

  const lockedCard = (body: React.ReactNode) => (
    <div className="space-y-6">
      <Link
        href={`${prefix}${backHref}`}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1B3A5C] hover:text-[#0F2640]"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.exam.backToModule}
      </Link>
      <div className="lb-card border border-slate-100 p-6 sm:p-8 space-y-4 text-center">
        <span className="mx-auto h-14 w-14 rounded-full bg-[#F5F0E8] text-[#5A6B7C] flex items-center justify-center">
          <Lock className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-extrabold text-[#0F2640]">{t.exam.title}</h1>
        {body}
        <Link
          href={`${prefix}${backHref}`}
          className="lb-btn-gold h-11 px-6 text-sm inline-flex items-center"
        >
          {t.exam.backToModule}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="bg-[#FFFFFF] min-h-screen pb-16">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-6">
        {!data.hasAccess ? (
          lockedCard(
            <p className="text-sm text-[#5A6B7C] max-w-md mx-auto">{t.exam.buyToUnlock}</p>
          )
        ) : !gate.unlocked ? (
          lockedCard(
            <div className="space-y-3 max-w-md mx-auto">
              <p className="text-sm text-[#5A6B7C]">
                {t.exam.lockedDesc.replaceAll("{remaining}", String(gate.remaining))}
              </p>
              <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-[#C9A84C]" style={{ width: `${gate.pct}%` }} />
              </div>
              <p className="text-xs font-bold text-[#5A6B7C] font-latin">
                {t.exam.progressLabel
                  .replaceAll("{completed}", String(gate.completedCount))
                  .replaceAll("{total}", String(gate.totalCount))
                  .replaceAll("{pct}", String(gate.pct))}
              </p>
              <p className="text-xs text-[#5A6B7C]">{t.exam.needNinety}</p>
            </div>
          )
        ) : (
          <FinalExamQuiz
            moduleId={data.course.id}
            moduleTitle={moduleTitle}
            questions={data.examQuestions}
            passPct={data.passPct}
            backHref={backHref}
            alreadyPassed={Boolean(data.certificate)}
            certificateId={data.certificate?.id ?? null}
          />
        )}

        {/* Already earned a certificate? Show it even from the locked
            states above (a re-pass only ever replaces this row). */}
        {data.certificate && (
          <div className="mt-6 lb-card border border-[#10B981]/30 p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-full bg-[#10B981]/15 text-[#047857] flex items-center justify-center">
                <Award className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#0F2640]">{t.exam.passedBadge}</p>
                <p className="text-xs text-[#5A6B7C]">
                  {t.exam.issuedLabel.replaceAll(
                    "{date}",
                    new Date(data.certificate.issued_at).toLocaleDateString(
                      locale === "ar" ? "ar-EG" : "en-GB",
                      { day: "numeric", month: "long", year: "numeric" }
                    )
                  )}
                </p>
              </div>
            </div>
            <CertificateDownloadButton certificateId={data.certificate.id} />
          </div>
        )}
      </div>
    </div>
  );
}
