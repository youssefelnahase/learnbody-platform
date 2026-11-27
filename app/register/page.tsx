"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AuthCardShell } from "@/components/AuthCardShell";
import { useI18n } from "@/components/I18nProvider";

export default function RegisterPage() {
  const { t, localizeHref } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (password.length < 8) {
      setError(t.auth.passwordMinError);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.auth.passwordMismatch);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      setSuccess(t.auth.checkEmailConfirm);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title={t.auth.createAccountTitle} subtitle={t.auth.registerSubtitle}>
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A6B7C]">{t.auth.name}</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Sara Mohamed"
            className="w-full h-11 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A6B7C]">{t.auth.email}</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-full h-11 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A6B7C]">{t.auth.password}</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full h-11 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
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
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full h-11 rounded-xl bg-[#F5F0E8] px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {success && (
          <p className="rounded-xl bg-[#10B981]/15 px-3.5 py-2.5 text-xs font-medium text-[#047857]">
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="lb-btn-gold w-full h-12 text-sm cursor-pointer disabled:opacity-60"
        >
          {loading ? "..." : t.auth.signUpBtn}
        </button>

        <div className="text-center space-y-2 pt-2">
          <Link
            href={localizeHref("/login")}
            className="block text-sm font-bold text-[#1B3A5C] hover:underline"
          >
            {t.auth.hasAccount}
          </Link>
          <p className="text-[11px] text-[#5A6B7C]">{t.auth.legalNotice}</p>
        </div>
      </form>
    </AuthCardShell>
  );
}
