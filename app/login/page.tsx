"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthCardShell } from "@/components/AuthCardShell";
import { useI18n } from "@/components/I18nProvider";

export default function LoginPage() {
  const { t, localizeHref } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/my-library";
  const urlError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    urlError === "admin_required"
      ? "Admin authorization is required."
      : urlError === "auth_link_invalid"
        ? t.auth.authLinkInvalid
        : null
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { code?: string; error?: string };
      if (!res.ok) {
        setError(data.code === "rate_limited" ? t.auth.rateLimited : data.error || "Login failed");
        return;
      }
      router.push(nextUrl.startsWith("/admin") ? nextUrl : localizeHref(nextUrl));
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title={t.auth.welcomeBack} subtitle={t.auth.loginSubtitle}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#5A6B7C]">{t.auth.email}</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-full h-12 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#5A6B7C]">{t.auth.password}</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full h-12 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
          />
        </div>

        <div className="flex justify-end">
          <Link
            href={localizeHref("/forgot-password")}
            className="text-xs font-semibold text-[#38BDF8] hover:underline"
          >
            {t.auth.forgotPassword}
          </Link>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="lb-btn-gold w-full h-12 text-sm cursor-pointer disabled:opacity-60"
        >
          {loading ? "..." : t.auth.signInBtn}
        </button>

        <div className="relative py-2 text-center">
          <span className="bg-white px-3 text-xs text-[#5A6B7C] relative z-10">{t.auth.or}</span>
          <div className="absolute inset-x-0 top-1/2 border-t border-slate-200" />
        </div>

        <div className="text-center space-y-2">
          <Link
            href={localizeHref("/register")}
            className="block text-sm font-bold text-[#1B3A5C] hover:underline"
          >
            {t.auth.noAccount}
          </Link>
          <p className="text-[11px] text-[#5A6B7C]">{t.auth.legalNotice}</p>
        </div>
      </form>
    </AuthCardShell>
  );
}
