"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Clock } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";

export default function WaitlistPage() {
  const { locale, t, localizeHref } = useI18n();
  const searchParams = useSearchParams();
  const courseSlug = searchParams.get("module") || searchParams.get("course") || "sensation";

  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          productOrCourse: courseSlug,
          locale,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to submit");
        return;
      }
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#F5F0E8] min-h-screen py-16 px-4">
      <div className="mx-auto max-w-lg lb-card p-8 sm:p-10 space-y-6">
        {submitted ? (
          <div className="text-center space-y-4">
            <span className="mx-auto h-14 w-14 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center justify-center">
              <Check className="h-7 w-7" />
            </span>
            <h1 className="text-2xl font-extrabold text-[#0F2640]">{t.waitlist.successTitle}</h1>
            <p className="text-sm text-[#5A6B7C]">{t.waitlist.successDesc}</p>
            <Link
              href={localizeHref(`/modules/${courseSlug}`)}
              className="lb-btn-gold inline-flex h-11 px-6 items-center text-sm"
            >
              {t.waitlist.backToCourse}
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A84C]/20 px-3 py-1 text-xs font-bold text-[#A8892E]">
                <Clock className="h-3.5 w-3.5" />
                <span>{t.course.comingSoon}</span>
              </span>
              <h1 className="text-2xl font-extrabold text-[#0F2640]">{t.waitlist.title}</h1>
              <p className="text-sm text-[#5A6B7C] leading-relaxed">{t.waitlist.subtitle}</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#5A6B7C]">
                  {t.waitlist.courseLabel}
                </label>
                <input
                  type="text"
                  value={courseSlug}
                  disabled
                  className="w-full h-11 rounded-xl bg-slate-100 px-3.5 text-sm font-bold text-[#0F2640] font-latin"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#5A6B7C]">
                  {t.waitlist.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="w-full h-12 rounded-xl border border-slate-200 bg-[#F5F0E8]/60 px-4 text-sm text-[#0F2640] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="lb-btn-gold w-full h-12 text-sm cursor-pointer disabled:opacity-60"
              >
                {loading ? "..." : t.waitlist.joinBtn}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
