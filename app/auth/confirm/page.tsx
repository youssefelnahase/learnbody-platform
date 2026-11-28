"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthCardShell } from "@/components/AuthCardShell";
import { useI18n } from "@/components/I18nProvider";

/**
 * Default Supabase email-link target.
 *
 * Supabase builds its email links (signup confirmation, password recovery,
 * email change, ...) on top of this page, e.g.:
 *   /auth/confirm?token_hash=...&type=recovery&next=/reset-password
 *
 * The token is verified by POSTing it to /api/auth/confirm — NOT by a GET.
 * Email clients and link checkers prefetch links, and a GET verification
 * would consume the single-use token before the user's browser runs it, so
 * the user would land on /login with "invalid link" even for a fresh email.
 * Prefetchers only issue GETs, so the token survives until this form is
 * submitted. The form auto-submits on load (a real browser runs the script);
 * the button below is the fallback for when it does not.
 */
export default function AuthConfirmPage() {
  const { t, locale, localizeHref } = useI18n();
  const searchParams = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const [submitted, setSubmitted] = useState(false);

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = searchParams.get("next") || "";
  const hasToken = Boolean(code || (tokenHash && type));

  // Auto-submit the verification form once the page loads in a real browser.
  // Link prefetchers fetch the HTML but do not run this script, so they
  // cannot consume the token.
  useEffect(() => {
    if (!hasToken || submitted) return;
    setSubmitted(true);
    formRef.current?.submit();
  }, [hasToken, submitted]);

  if (!hasToken) {
    return (
      <AuthCardShell
        title={locale === "ar" ? "رابط غير صالح" : "Invalid link"}
        subtitle={t.auth.authLinkInvalid}
      >
        <div className="text-center">
          <Link
            href={localizeHref("/forgot-password")}
            className="lb-btn-gold inline-flex h-11 items-center px-6 text-sm"
          >
            {t.auth.requestNewLink}
          </Link>
        </div>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell
      title={locale === "ar" ? "جارٍ تأكيد الرابط…" : "Confirming your link…"}
      subtitle={
        locale === "ar"
          ? "يرجى الانتظار بينما نتحقق من الرابط."
          : "Please wait while we verify your link."
      }
    >
      <form ref={formRef} action="/api/auth/confirm" method="post" className="space-y-4">
        {code && <input type="hidden" name="code" value={code} />}
        {tokenHash && <input type="hidden" name="token_hash" value={tokenHash} />}
        {type && <input type="hidden" name="type" value={type} />}
        <input type="hidden" name="next" value={next} />
        <div className="flex items-center justify-center gap-2 py-2 text-sm text-[#5A6B7C]">
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#C9A84C] border-t-transparent" />
          {locale === "ar" ? "جارٍ التحقق…" : "Verifying…"}
        </div>
        <button
          type="submit"
          disabled={submitted}
          className="lb-btn-gold h-11 w-full text-sm disabled:opacity-60"
        >
          {locale === "ar" ? "متابعة" : "Continue"}
        </button>
      </form>
    </AuthCardShell>
  );
}
