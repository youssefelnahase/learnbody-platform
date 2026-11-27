"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AuthCardShell } from "@/components/AuthCardShell";
import { useI18n } from "@/components/I18nProvider";

export default function ForgotPasswordPage() {
  const { t, localizeHref } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title={t.auth.forgotTitle} subtitle={t.auth.forgotSubtitle}>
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

        {sent && (
          <p className="rounded-xl bg-[#10B981]/15 px-3.5 py-2.5 text-xs font-medium text-[#047857]">
            {t.auth.resetSent}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="lb-btn-gold w-full h-12 text-sm cursor-pointer disabled:opacity-60"
        >
          {loading ? "..." : t.auth.sendResetBtn}
        </button>

        <div className="text-center pt-2">
          <Link
            href={localizeHref("/login")}
            className="text-sm font-bold text-[#1B3A5C] hover:underline"
          >
            {t.auth.hasAccount}
          </Link>
        </div>
      </form>
    </AuthCardShell>
  );
}
