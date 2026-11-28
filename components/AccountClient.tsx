"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useI18n } from "@/components/I18nProvider";
import type { Locale, Purchase } from "@/lib/types";

export function AccountClient({
  initialName,
  email,
  initialLocale,
  purchases,
  completedCount,
  correctCount,
}: {
  initialName: string;
  email: string;
  initialLocale: Locale;
  purchases: Array<Purchase & { courseTitle: string; courseSlug: string | null }>;
  completedCount: number;
  correctCount: number;
}) {
  const { t, setLocale, localizeHref } = useI18n();
  const [name, setName] = useState(initialName);
  const [preferredLocale, setPreferredLocale] = useState<Locale>(initialLocale);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, preferredLocale }),
    });
    setSaving(false);
    if (res.ok) {
      setLocale(preferredLocale);
      setSavedMsg(true);
    }
  };

  return (
    <div className="bg-[#F5F0E8] min-h-screen py-10 pb-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-6">
        <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0F2640]">{t.account.title}</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Profile Form */}
          <form onSubmit={handleSave} className="lb-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0F2640]">{t.account.profile}</h2>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#5A6B7C]">{t.auth.name}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full h-11 rounded-xl border border-slate-200 bg-[#F5F0E8]/60 px-3.5 text-sm text-[#0F2640]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#5A6B7C]">{t.auth.email}</label>
              <input
                type="email"
                value={email}
                disabled
                className="w-full h-11 rounded-xl border border-slate-200 bg-slate-100 px-3.5 text-sm text-[#5A6B7C]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#5A6B7C]">
                {t.account.languagePref}
              </label>
              <select
                value={preferredLocale}
                onChange={(e) => setPreferredLocale(e.target.value as Locale)}
                className="w-full h-11 rounded-xl border border-slate-200 bg-[#F5F0E8]/60 px-3.5 text-sm text-[#0F2640]"
              >
                <option value="en">English (Default)</option>
                <option value="ar">العربية (RTL)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="lb-btn-gold h-11 px-6 text-sm cursor-pointer disabled:opacity-60"
            >
              {t.account.saveChanges}
            </button>

            {savedMsg && <p className="text-xs font-semibold text-[#10B981]">{t.account.saved}</p>}
          </form>

          {/* Progress Summary */}
          <div className="lb-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#0F2640]">{t.account.progressSummary}</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#F5F0E8] p-4">
                <p className="text-2xl font-extrabold text-[#0F2640] font-latin">{completedCount}</p>
                <p className="text-xs text-[#5A6B7C] mt-1">{t.library.topicsCompleted}</p>
              </div>
              <div className="rounded-xl bg-[#F5F0E8] p-4">
                <p className="text-2xl font-extrabold text-[#10B981] font-latin">{correctCount}</p>
                <p className="text-xs text-[#5A6B7C] mt-1">{t.library.correctAnswers}</p>
              </div>
            </div>
            <Link
              href={localizeHref("/my-library")}
              className="lb-btn-outline-navy w-full h-11 inline-flex items-center justify-center text-sm"
            >
              {t.nav.myLibrary}
            </Link>
          </div>
        </div>

        {/* Purchases */}
        <div className="lb-card p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0F2640]">{t.account.purchases}</h2>
          {purchases.length === 0 ? (
            <p className="text-sm text-[#5A6B7C]">{t.account.noPurchases}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-bold text-[#0F2640]">{p.courseTitle}</p>
                    <p className="text-xs text-[#5A6B7C] font-latin">
                      {new Date(p.purchased_at).toISOString().slice(0, 10)} • {p.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#0F2640] font-latin">
                      EGP {p.price_paid_egp}
                    </span>
                    {p.courseSlug && (
                      <Link
                        href={localizeHref(`/modules/${p.courseSlug}`)}
                        className="text-xs font-bold text-[#0284C7] hover:underline"
                      >
                        Open
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
