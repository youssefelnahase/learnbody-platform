"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCardShell } from "@/components/AuthCardShell";
import { useI18n } from "@/components/I18nProvider";

export default function ResetPasswordPage() {
  const { t, localizeHref } = useI18n();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // The page is only reachable with a valid recovery session, created by
  // /auth/confirm from the email link. Without one the form must not be
  // shown at all — an update could never succeed.
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  // The recovery session is established server-side by /auth/confirm
  // from the email link. Check it with a plain fetch — this page must
  // not create a Supabase browser client: that crashed every page that
  // did it on mount (the header pages, and this page itself).
  useEffect(() => {
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data) =>
        setHasSession(Boolean((data as { user?: unknown }).user))
      )
      .catch(() => setHasSession(false))
      .finally(() => setCheckingSession(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t.auth.passwordMinError);
      return;
    }
    if (password !== confirm) {
      setError(t.auth.passwordMismatch);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(
          data.error === "no_session"
            ? t.auth.resetLinkInvalid
            : (data.error ?? t.auth.resetLinkInvalid)
        );
        return;
      }
      router.push(localizeHref("/my-library"));
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <AuthCardShell title={t.auth.resetTitle} subtitle={t.auth.resetSubtitle}>
        <p className="py-6 text-center text-sm text-[#5A6B7C]">{t.auth.resetLinkChecking}</p>
      </AuthCardShell>
    );
  }

  if (!hasSession) {
    return (
      <AuthCardShell title={t.auth.resetTitle} subtitle={t.auth.resetSubtitle}>
        <div className="space-y-4">
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {t.auth.resetLinkInvalid}
          </p>
          <p className="text-sm leading-relaxed text-[#5A6B7C]">
            {t.auth.resetLinkInvalidDesc}
          </p>
          <Link
            href={localizeHref("/forgot-password")}
            className="lb-btn-gold w-full h-12 inline-flex items-center justify-center text-sm"
          >
            {t.auth.requestNewLink}
          </Link>
        </div>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell title={t.auth.resetTitle} subtitle={t.auth.resetSubtitle}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A6B7C]">{t.auth.password}</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-12 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640]"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A6B7C]">
            {t.auth.confirmPassword}
          </label>
          <input
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full h-12 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640]"
          />
        </div>
        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700">{error}</p>
        )}
        <button type="submit" disabled={loading} className="lb-btn-gold w-full h-12 text-sm cursor-pointer">
          {t.auth.updatePasswordBtn}
        </button>
      </form>
    </AuthCardShell>
  );
}
