import React from "react";
import { getServerLocale } from "@/lib/i18n/server";

export interface StaticSection {
  headingEn: string;
  headingAr: string;
  bodyEn: string;
  bodyAr: string;
}

export async function StaticPageShell({
  titleEn,
  titleAr,
  subtitleEn,
  subtitleAr,
  sections,
}: {
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  sections: StaticSection[];
}) {
  const locale = await getServerLocale();

  return (
    <div className="bg-[#F5F0E8] min-h-screen py-12 pb-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0F2640]">
            {locale === "ar" ? titleAr : titleEn}
          </h1>
          <p className="text-sm sm:text-base text-[#5A6B7C]">
            {locale === "ar" ? subtitleAr : subtitleEn}
          </p>
        </div>

        <div className="lb-card p-6 sm:p-8 space-y-6">
          {sections.map((s, idx) => (
            <section key={idx} className="space-y-2">
              <h2 className="text-lg font-bold text-[#0F2640]">
                {locale === "ar" ? s.headingAr : s.headingEn}
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#5A6B7C] whitespace-pre-line">
                {locale === "ar" ? s.bodyAr : s.bodyEn}
              </p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
