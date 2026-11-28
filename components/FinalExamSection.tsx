import React from "react";
import Link from "next/link";
import { Award, GraduationCap, Lock } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { CertificateDownloadButton } from "@/components/CertificateDownloadButton";

/**
 * v3 Phase 3 — the final-exam section on the module page (replaces the
 * Phase 1 shell). Server-rendered from the module page's data; no dead
 * buttons: every state links somewhere real.
 *
 * States:
 * - not logged in  -> log in to take the exam
 * - no access      -> buy the module to unlock the exam
 * - certificate    -> "Passed — view certificate" + download (+ retake)
 * - unlocked 90%   -> "Take the final exam"
 * - locked         -> progress bar + how many lessons remain
 */
export function FinalExamSection({
  t,
  locale,
  moduleSlug,
  totalLessons,
  completedLessons,
  hasAccess,
  isLoggedIn,
  certificateId,
  certificateIssuedAt,
}: {
  t: Dictionary;
  locale: Locale;
  moduleSlug: string;
  totalLessons: number;
  completedLessons: number;
  hasAccess: boolean;
  isLoggedIn: boolean;
  certificateId: string | null;
  certificateIssuedAt: string | null;
}) {
  const prefix = locale === "ar" ? "/ar" : "";
  const pct =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const remaining = Math.max(0, totalLessons - completedLessons);
  const unlocked = totalLessons > 0 && completedLessons * 100 >= 90 * totalLessons;

  return (
    <section id="final-exam" className="bg-white pb-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="rounded-[18px] border border-[#E8D5B7] bg-[#F5F0E8] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="h-12 w-12 rounded-full bg-[#0F2640] text-[#C9A84C] flex items-center justify-center shrink-0">
              {certificateId ? <Award className="h-6 w-6" /> : <GraduationCap className="h-6 w-6" />}
            </span>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0F2640]">
                {t.module.finalExam}
              </h2>
              {certificateId ? (
                <>
                  <p className="text-sm font-bold text-[#047857]">{t.exam.passedBadge}</p>
                  {certificateIssuedAt && (
                    <p className="text-xs text-[#5A6B7C]">
                      {t.exam.issuedLabel.replaceAll(
                        "{date}",
                        new Date(certificateIssuedAt).toLocaleDateString(
                          locale === "ar" ? "ar-EG" : "en-GB",
                          { day: "numeric", month: "long", year: "numeric" }
                        )
                      )}
                    </p>
                  )}
                </>
              ) : !isLoggedIn ? (
                <p className="text-sm text-[#5A6B7C] leading-relaxed max-w-2xl">
                  {t.exam.loginRequired}
                </p>
              ) : !hasAccess ? (
                <p className="text-sm text-[#5A6B7C] leading-relaxed max-w-2xl">
                  {t.exam.buyToUnlock}
                </p>
              ) : unlocked ? (
                <p className="text-sm text-[#5A6B7C] leading-relaxed max-w-2xl">
                  {t.exam.readyDesc}
                </p>
              ) : (
                <div className="space-y-2 max-w-2xl">
                  <p className="text-sm text-[#5A6B7C] leading-relaxed">
                    {t.exam.lockedDesc.replaceAll("{remaining}", String(remaining))}
                  </p>
                  <div className="h-2.5 w-full max-w-md rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-[#C9A84C]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs font-bold text-[#5A6B7C] font-latin">
                    {t.exam.progressLabel
                      .replaceAll("{completed}", String(completedLessons))
                      .replaceAll("{total}", String(totalLessons))
                      .replaceAll("{pct}", String(pct))}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            {certificateId ? (
              <>
                <CertificateDownloadButton certificateId={certificateId} />
                <Link
                  href={`${prefix}/modules/${moduleSlug}/exam`}
                  className="lb-btn-outline-navy h-10 px-5 text-xs inline-flex items-center"
                >
                  {t.exam.retake}
                </Link>
              </>
            ) : !isLoggedIn ? (
              <Link
                href={`${prefix}/login?next=/modules/${moduleSlug}/exam`}
                className="lb-btn-gold h-11 px-5 text-xs inline-flex items-center"
              >
                {t.exam.loginToTake}
              </Link>
            ) : !hasAccess || !unlocked ? (
              <span className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-5 text-xs font-bold text-[#5A6B7C]">
                <Lock className="h-4 w-4" />
                {t.exam.lockedBadge}
              </span>
            ) : (
              <Link
                href={`${prefix}/modules/${moduleSlug}/exam`}
                className="lb-btn-gold h-11 px-5 text-xs inline-flex items-center gap-2"
              >
                <GraduationCap className="h-4 w-4" />
                {t.exam.takeExam}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
