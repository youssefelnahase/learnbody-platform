"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Globe, LogOut, MoreVertical, Search, ShieldCheck, User, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useI18n } from "@/components/I18nProvider";
import type { AuthSessionUser } from "@/lib/auth-guards";

export function Header({
  user,
  blogUrl,
}: {
  user: AuthSessionUser | null;
  blogUrl: string;
}) {
  const { locale, t, toggleLocale, localizeHref } = useI18n();
  const pathname = usePathname() || "/";
  const cleanPath = pathname.replace(/^\/ar(?=\/|$)/, "") || "/";
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // The header is fed by a server prop from the root layout, but soft
  // navigation does not re-run the layout — so after login/logout the
  // header kept showing the stale state until a manual refresh. Keep a
  // client-side copy and re-check the live session from the server
  // whenever the route changes.
  //
  // Deliberately NO Supabase browser client here: the earlier version
  // subscribed to onAuthStateChange and refreshed the layout from the
  // listener, and that crashed every page that renders the header (the
  // auth pages, which have no header, stayed fine). This version only
  // does a plain fetch of /api/auth/session — no client, no listener,
  // no router.refresh in the header itself — so there is nothing that
  // can loop or crash.
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(user);

  // Follow the server prop when it changes (full refresh / router.refresh).
  // Guard by identity: the server builds a fresh object on every render,
  // so only adopt it when the user actually changed.
  useEffect(() => {
    setCurrentUser((prev) =>
      prev?.id === user?.id && prev?.role === user?.role ? prev : user
    );
  }, [user]);

  // Re-check the live session whenever the route changes. Login and
  // logout both navigate (login redirects to /my-library, logout goes
  // to /), so the header flips immediately, with no manual refresh.
  useEffect(() => {
    let mounted = true;
    const checkSession = async () => {
      try {
        const res = await fetch("/api/auth/session");
        const data = (await res.json()) as { user?: AuthSessionUser | null };
        if (!mounted) return;
        const next = data.user ?? null;
        setCurrentUser((prev) =>
          prev?.id === next?.id && prev?.role === next?.role ? prev : next
        );
      } catch {
        // Keep the previous state if the lookup fails.
      }
    };
    void checkSession();
    return () => {
      mounted = false;
    };
    // Re-run on navigation only. The session is also fed by the server
    // prop above, so a failed lookup never leaves the header wrong for
    // long — the next navigation or refresh corrects it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    const target = localizeHref(q ? `/search?q=${encodeURIComponent(q)}` : "/modules");
    setMobileMenuOpen(false);
    router.push(target);
  };

  const handleLogout = async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    setMobileMenuOpen(false);
    // Flip the header immediately. Relying on router.refresh() + the
    // route change was not enough: when logging out from the home page
    // the push to "/" does not change the pathname, so the session
    // re-check never re-ran and the header stayed logged-in until the
    // next navigation. Setting the state here makes the flip instant;
    // the prop and fetch effects below will confirm the same value.
    if (res.ok) setCurrentUser(null);
    router.refresh();
    router.push(localizeHref("/"));
  };

  const navItems = [
    { label: t.nav.home, href: "/", active: cleanPath === "/" },
    {
      label: t.nav.courses,
      href: "/modules",
      active: cleanPath.startsWith("/modules") || cleanPath.startsWith("/sections"),
    },
    {
      label: t.nav.learningPaths,
      href: "/learning-paths",
      active: cleanPath.startsWith("/learning-paths"),
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 md:h-[72px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand (never flipped in RTL) */}
        <Link href={localizeHref("/")} className="flex items-center shrink-0">
          <BrandLogo variant="light" />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#1E293B]">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={localizeHref(item.href)}
              className={`py-2 transition-colors border-b-2 ${
                item.active
                  ? "border-[#C9A84C] text-[#0F2640] font-semibold"
                  : "border-transparent text-[#5A6B7C] hover:text-[#0F2640]"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <a
            href={blogUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2 border-b-2 border-transparent text-[#5A6B7C] hover:text-[#0F2640] transition-colors"
          >
            {t.nav.blog}
          </a>
        </nav>

        {/* Desktop Search */}
        <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-xs lg:max-w-sm">
          <div className="relative w-full">
            <Search
              className={`absolute top-1/2 -translate-y-1/2 h-4 w-4 text-[#C9A84C] ${
                locale === "ar" ? "left-3.5" : "left-3.5"
              }`}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.nav.searchPlaceholder}
              aria-label={t.nav.searchPlaceholder}
              className="w-full h-10 rounded-full border border-slate-200 bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#1E293B] placeholder:text-[#5A6B7C]/80 focus:border-[#38BDF8] focus:bg-white focus:outline-none transition"
            />
          </div>
        </form>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Switcher EN | عربي */}
          <button
            type="button"
            onClick={toggleLocale}
            aria-label="Switch language"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-[#1B3A5C] hover:border-[#C9A84C] transition cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-[#C9A84C]" />
            <span>{locale === "en" ? "EN | عربي" : "عربي | EN"}</span>
          </button>

          {currentUser ? (
            <div className="hidden md:flex items-center gap-2">
              {currentUser.role && (
                <Link
                  href="/admin"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0F2640] px-3.5 text-xs font-semibold text-[#C9A84C] hover:bg-[#1B3A5C] transition"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t.nav.admin}</span>
                </Link>
              )}
              <Link
                href={localizeHref("/my-library")}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 px-3.5 text-sm font-semibold text-[#1B3A5C] hover:bg-[#F5F0E8] transition"
              >
                <BookOpen className="h-4 w-4 text-[#C9A84C]" />
                <span>{t.nav.myLibrary}</span>
              </Link>
              <Link
                href={localizeHref("/account")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F0E8] text-[#1B3A5C] hover:bg-[#E8D5B7]/60 transition"
                title={t.nav.account}
              >
                <User className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title={t.nav.logout}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-[#5A6B7C] hover:text-red-600 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2.5">
              <Link
                href={localizeHref("/login")}
                className="px-3 py-2 text-sm font-semibold text-[#1B3A5C] hover:text-[#0F2640] transition"
              >
                {t.nav.login}
              </Link>
              <Link
                href={localizeHref("/register")}
                className="lb-btn-gold inline-flex h-10 items-center px-5 text-sm"
              >
                {t.nav.getStarted}
              </Link>
            </div>
          )}

          {/* Mobile 3-dot gold menu button (matching mockup 05) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100 text-[#C9A84C] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <MoreVertical className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white px-4 py-4 space-y-3 shadow-lg">
          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#C9A84C]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.nav.searchPlaceholder}
              className="w-full h-11 rounded-full border border-slate-200 bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#1E293B]"
            />
          </form>

          <div className="flex flex-col gap-1 text-sm font-semibold text-[#1B3A5C]">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={localizeHref(item.href)}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-[#F5F0E8]"
              >
                {item.label}
              </Link>
            ))}
            <a
              href={blogUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl px-3 py-2.5 hover:bg-[#F5F0E8]"
            >
              {t.nav.blog}
            </a>
            {currentUser?.role && (
              <Link
                href="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 bg-[#0F2640] text-[#C9A84C]"
              >
                {t.nav.admin}
              </Link>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
            {currentUser ? (
              <>
                <Link
                  href={localizeHref("/my-library")}
                  onClick={() => setMobileMenuOpen(false)}
                  className="lb-btn-gold flex-1 h-11 inline-flex items-center justify-center text-sm"
                >
                  {t.nav.myLibrary}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="lb-btn-outline-navy h-11 px-4 text-sm"
                >
                  {t.nav.logout}
                </button>
              </>
            ) : (
              <>
                <Link
                  href={localizeHref("/login")}
                  onClick={() => setMobileMenuOpen(false)}
                  className="lb-btn-outline-navy flex-1 h-11 inline-flex items-center justify-center text-sm"
                >
                  {t.nav.login}
                </Link>
                <Link
                  href={localizeHref("/register")}
                  onClick={() => setMobileMenuOpen(false)}
                  className="lb-btn-gold flex-1 h-11 inline-flex items-center justify-center text-sm"
                >
                  {t.nav.getStarted}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
