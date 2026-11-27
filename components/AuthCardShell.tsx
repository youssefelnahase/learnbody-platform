"use client";

import React from "react";
import Link from "next/link";
import { EcgLine } from "@/components/EcgLine";
import { useI18n } from "@/components/I18nProvider";

export function AuthCardShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { locale, toggleLocale, localizeHref } = useI18n();

  return (
    <div className="relative min-h-screen bg-[#0F2640] flex flex-col items-center justify-center px-4 py-12 overflow-hidden">
      {/* Two faint ECG lines matching mockup 04 */}
      <EcgLine className="absolute top-16 inset-x-0 w-full h-20" opacity={0.28} />
      <EcgLine className="absolute bottom-16 inset-x-0 w-full h-20" opacity={0.28} />

      <div className="relative z-10 w-full max-w-[460px] rounded-[24px] bg-white p-8 sm:p-10 shadow-[0_16px_48px_rgba(0,0,0,0.28)] space-y-6">
        <div className="flex items-center justify-between">
          <Link href={localizeHref("/")} className="text-xs font-semibold text-[#5A6B7C] hover:text-[#0F2640]">
            ← LearnBody
          </Link>
          <button
            type="button"
            onClick={toggleLocale}
            className="text-xs font-bold text-[#1B3A5C] hover:text-[#C9A84C] cursor-pointer"
          >
            {locale === "en" ? "عربي" : "EN"}
          </button>
        </div>

        <div className="text-center space-y-2">
          <Link href={localizeHref("/")} className="inline-block">
            <img
              src="/brand/logo-icon.png"
              alt="LearnBody"
              className="h-[72px] w-[72px] rounded-2xl mx-auto object-contain"
            />
          </Link>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-[#0F2640] pt-1">{title}</h1>
          <p className="text-xs sm:text-sm text-[#5A6B7C]">{subtitle}</p>
        </div>

        {children}
      </div>
    </div>
  );
}
