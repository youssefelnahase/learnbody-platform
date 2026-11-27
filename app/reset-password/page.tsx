"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCardShell } from "@/components/AuthCardShell";
import { useI18n } from "@/components/I18nProvider";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const { t, localizeHref } = useI18n();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      const supabase = createBrowserSupabaseClient();
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        setError(err.message);
        return;
      }
      router.push(localizeHref("/my-library"));
    } finally {
      setLoading(false);
    }
  };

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
