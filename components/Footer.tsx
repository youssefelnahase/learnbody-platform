"use client";

import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { useI18n } from "@/components/I18nProvider";

export function Footer({ blogUrl }: { blogUrl: string }) {
  const { t, localizeHref } = useI18n();

  return (
    <footer className="bg-[#0F2640] text-[#B8C6D4] pb-20 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          <div className="md:col-span-1 space-y-3">
            <Link href={localizeHref("/")}>
              <BrandLogo variant="dark" />
            </Link>
            <p className="text-xs leading-relaxed text-[#B8C6D4]">{t.brand.tagline}</p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">{t.footer.product}</h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href={localizeHref("/modules")} className="hover:text-[#C9A84C] transition">
                  {t.footer.courses}
                </Link>
              </li>
              <li>
                <Link href={localizeHref("/learning-paths")} className="hover:text-[#C9A84C] transition">
                  {t.footer.learningPaths}
                </Link>
              </li>
              <li>
                <Link href={localizeHref("/pricing")} className="hover:text-[#C9A84C] transition">
                  {t.footer.pricing}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">{t.footer.company}</h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href={localizeHref("/about")} className="hover:text-[#C9A84C] transition">
                  {t.footer.about}
                </Link>
              </li>
              <li>
                <a
                  href={blogUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C9A84C] transition"
                >
                  {t.footer.blog}
                </a>
              </li>
              <li>
                <Link href={localizeHref("/contact")} className="hover:text-[#C9A84C] transition">
                  {t.footer.contact}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">{t.footer.resources}</h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href={localizeHref("/faq")} className="hover:text-[#C9A84C] transition">
                  {t.footer.faq}
                </Link>
              </li>
              <li>
                <Link href={localizeHref("/modules")} className="hover:text-[#C9A84C] transition">
                  {t.footer.freeLessons}
                </Link>
              </li>
              <li>
                <Link href={localizeHref("/my-library")} className="hover:text-[#C9A84C] transition">
                  {t.nav.myLibrary}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">{t.footer.legal}</h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href={localizeHref("/terms")} className="hover:text-[#C9A84C] transition">
                  {t.footer.terms}
                </Link>
              </li>
              <li>
                <Link href={localizeHref("/privacy")} className="hover:text-[#C9A84C] transition">
                  {t.footer.privacy}
                </Link>
              </li>
              <li>
                <Link href={localizeHref("/refund-policy")} className="hover:text-[#C9A84C] transition">
                  {t.footer.refundPolicy}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#B8C6D4]/80">
          <span>{t.brand.copyright}</span>
          <span>{t.brand.madeBy}</span>
        </div>
      </div>
    </footer>
  );
}
