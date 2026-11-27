"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, Library, User } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";

export function BottomNav() {
  const { t, localizeHref } = useI18n();
  const pathname = usePathname() || "/";
  const clean = pathname.replace(/^\/ar(?=\/|$)/, "") || "/";

  if (clean.startsWith("/admin")) return null;

  const tabs = [
    { label: t.nav.home, href: "/", icon: Home, active: clean === "/" },
    {
      label: t.nav.courses,
      href: "/courses",
      icon: Library,
      active: clean.startsWith("/courses") || clean.startsWith("/sections"),
    },
    {
      label: t.nav.myLibrary,
      href: "/my-library",
      icon: BookOpen,
      active: clean.startsWith("/my-library"),
    },
    {
      label: t.nav.account,
      href: "/account",
      icon: User,
      active: clean.startsWith("/account") || clean.startsWith("/login"),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden h-16 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,38,64,0.08)]"
    >
      <div className="grid grid-cols-4 h-full">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={localizeHref(tab.href)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-semibold transition-colors ${
                tab.active ? "text-[#0F2640]" : "text-[#5A6B7C]"
              }`}
            >
              <span className="relative flex items-center justify-center">
                {tab.active ? (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#C9A84C] mb-1" />
                ) : (
                  <Icon className="h-4 w-4 text-[#5A6B7C]" />
                )}
              </span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
