"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Upload } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import type { PaymentMethod } from "@/lib/types";

interface CheckoutCourse {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string | null;
  price_egp: number;
  /** v3: how many subjects / lessons the bought module contains. */
  subjectCount?: number;
  lessonCount?: number;
}

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export function CheckoutForm({
  courses,
  vodafoneCashNumber,
  instapayNumber,
}: {
  courses: CheckoutCourse[];
  vodafoneCashNumber: string;
  instapayNumber: string;
}) {
  const { locale, t, localizeHref } = useI18n();
  const isAr = locale === "ar";
  const co = t.checkout;

  const courseIds = useMemo(() => courses.map((c) => c.id), [courses]);
  const subtotal = useMemo(
    () => courses.reduce((sum, c) => sum + (c.price_egp || 0), 0),
    [courses]
  );

  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<{
    pctOff: number;
    discountEgp: number;
    totalEgp: number;
  } | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);

  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [senderName, setSenderName] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState<PaymentMethod | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const total = coupon ? coupon.totalEgp : subtotal;
  const discountEgp = coupon ? coupon.discountEgp : 0;

  const titleOf = (c: CheckoutCourse) =>
    isAr && c.title_ar ? c.title_ar : c.title_en;

  const copyNumber = async (which: PaymentMethod, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  };

  const applyCoupon = async () => {
    const code = couponCode.trim();
    if (!code) return;
    setCouponChecking(true);
    setCouponMsg(null);
    try {
      const res = await fetch("/api/checkout/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, courseIds }),
      });
      const data = (await res.json()) as {
        valid?: boolean;
        pctOff?: number;
        discountEgp?: number;
        totalEgp?: number;
        error?: string;
      };
      if (res.ok && data.valid) {
        setCoupon({
          pctOff: data.pctOff ?? 0,
          discountEgp: data.discountEgp ?? 0,
          totalEgp: data.totalEgp ?? subtotal,
        });
        setCouponMsg(co.couponApplied);
      } else {
        setCoupon(null);
        setCouponMsg(data.error || co.couponInvalid);
      }
    } catch {
      setCoupon(null);
      setCouponMsg(co.couponInvalid);
    } finally {
      setCouponChecking(false);
    }
  };

  const onReceiptChange = (file: File | null) => {
    setError(null);
    if (!file) {
      setReceipt(null);
      setReceiptPreview(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setReceipt(null);
      setReceiptPreview(null);
      setError(co.receiptNotImage);
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceipt(null);
      setReceiptPreview(null);
      setError(co.receiptTooBig);
      return;
    }
    setReceipt(file);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!method) {
      setError(co.chooseMethod);
      return;
    }
    if (!receipt) {
      setError(co.receiptRequired);
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("courseIds", JSON.stringify(courseIds));
      fd.append("couponCode", coupon ? couponCode.trim().toUpperCase() : "");
      fd.append("paymentMethod", method);
      fd.append("senderName", senderName.trim());
      fd.append("senderPhone", senderPhone.trim());
      fd.append("receipt", receipt);
      const res = await fetch("/api/checkout/manual-payment", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || co.submitError);
        return;
      }
      setSubmitted(true);
    } catch {
      setError(co.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="lb-card p-8 text-center space-y-4">
        <span className="mx-auto h-12 w-12 rounded-full bg-[#10B981]/15 text-[#047857] flex items-center justify-center">
          <Check className="h-6 w-6" />
        </span>
        <h1 className="text-2xl font-extrabold text-[#0F2640]">{co.successTitle}</h1>
        <p className="text-sm leading-relaxed text-[#5A6B7C] max-w-md mx-auto">
          {co.successDesc}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href={localizeHref("/my-library")}
            className="lb-btn-gold h-11 px-6 text-sm inline-flex items-center justify-center"
          >
            {co.viewLibrary}
          </Link>
          <Link
            href={localizeHref("/modules")}
            className="lb-btn-outline-navy h-11 px-6 text-sm inline-flex items-center justify-center"
          >
            {co.backToCourses}
          </Link>
        </div>
      </div>
    );
  }

  const methods: Array<{
    id: PaymentMethod;
    label: string;
    number: string;
  }> = [
    { id: "vodafone_cash", label: co.vodafoneCash, number: vodafoneCashNumber },
    { id: "instapay", label: co.instapay, number: instapayNumber },
  ];

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-extrabold text-[#0F2640]">{co.title}</h1>
        <p className="text-sm text-[#5A6B7C]">{co.subtitle}</p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Order summary */}
        <div className="lb-card p-6 space-y-3">
          <h2 className="text-base font-bold text-[#0F2640]">{co.orderSummary}</h2>
          <div className="divide-y divide-slate-100">
            {courses.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <span className="font-semibold text-[#0F2640]">
                  {titleOf(c)}
                  {typeof c.subjectCount === "number" && typeof c.lessonCount === "number" && (
                    <span className="block text-xs font-normal text-[#5A6B7C] mt-0.5">
                      {c.subjectCount} {t.module.subjects} • {c.lessonCount}{" "}
                      {t.module.lessonsCount}
                    </span>
                  )}
                </span>
                <span className="font-bold font-latin text-[#0F2640]">EGP {c.price_egp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 space-y-1 text-sm border-t border-slate-100">
            <div className="flex items-center justify-between text-[#5A6B7C]">
              <span>{co.subtotal}</span>
              <span className="font-latin font-semibold">EGP {subtotal}</span>
            </div>
            {coupon && (
              <div className="flex items-center justify-between text-[#047857]">
                <span>
                  {co.discount} ({coupon.pctOff}%)
                </span>
                <span className="font-latin font-semibold">− EGP {discountEgp}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 text-base font-extrabold text-[#0F2640]">
              <span>{co.total}</span>
              <span className="font-latin">EGP {total}</span>
            </div>
          </div>
        </div>

        {/* Coupon */}
        <div className="lb-card p-6 space-y-3">
          <label className="text-sm font-bold text-[#0F2640]">{co.couponLabel}</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => {
                setCouponCode(e.target.value);
                setCoupon(null);
                setCouponMsg(null);
              }}
              placeholder={co.couponPlaceholder}
              className="flex-1 h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm uppercase font-latin"
            />
            <button
              type="button"
              onClick={applyCoupon}
              disabled={couponChecking || !couponCode.trim()}
              className="lb-btn-outline-navy h-11 px-5 text-xs cursor-pointer disabled:opacity-50"
            >
              {couponChecking ? co.couponChecking : co.couponApply}
            </button>
          </div>
          {couponMsg && (
            <p
              className={`text-xs font-semibold ${
                coupon ? "text-[#047857]" : "text-red-700"
              }`}
            >
              {couponMsg}
            </p>
          )}
        </div>

        {/* Payment method */}
        <div className="lb-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F2640]">{co.paymentMethod}</h2>
          <div className="space-y-3">
            {methods.map((m) => (
              <label
                key={m.id}
                className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition ${
                  method === m.id
                    ? "border-[#C9A84C] bg-[#F5F0E8]"
                    : "border-slate-200 bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={method === m.id}
                  onChange={() => setMethod(m.id)}
                  className="mt-1 accent-[#C9A84C]"
                />
                <span className="flex-1 space-y-1">
                  <span className="block text-sm font-bold text-[#0F2640]">{m.label}</span>
                  <span className="block text-xs text-[#5A6B7C]">{co.payToNumber}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-latin font-extrabold text-lg text-[#0F2640] tracking-wide">
                      {m.number}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        copyNumber(m.id, m.number);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#1B3A5C] hover:border-[#C9A84C] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {copied === m.id ? co.copied : co.copyNumber}
                    </button>
                  </span>
                </span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#5A6B7C]">{co.senderName}</label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder={co.senderNamePlaceholder}
                className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#5A6B7C]">{co.senderPhone}</label>
              <input
                type="tel"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder={co.senderPhonePlaceholder}
                className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm font-latin"
              />
            </div>
          </div>
        </div>

        {/* Receipt upload */}
        <div className="lb-card p-6 space-y-3">
          <h2 className="text-base font-bold text-[#0F2640]">{co.receiptLabel}</h2>
          <p className="text-xs text-[#5A6B7C]">{co.receiptHint}</p>
          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-6 cursor-pointer hover:border-[#C9A84C] transition">
            <Upload className="h-6 w-6 text-[#C9A84C]" />
            <span className="text-sm font-semibold text-[#1B3A5C]">
              {receipt ? receipt.name : co.receiptLabel}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onReceiptChange(e.target.files?.[0] ?? null)}
            />
          </label>
          {receiptPreview && (
            <img
              src={receiptPreview}
              alt="Receipt preview"
              className="max-h-64 w-auto mx-auto rounded-xl border border-slate-200"
            />
          )}
          <p className="text-sm font-bold text-[#0F2640]">
            {co.amountToPay}: <span className="font-latin">EGP {total}</span>
          </p>
        </div>

        <p className="rounded-xl border border-[#E5DCC8] bg-[#F5F0E8] px-4 py-3 text-xs leading-relaxed text-[#5A6B7C]">
          {co.noRefundNotice}{" "}
          <Link
            href={localizeHref("/refund-policy")}
            className="font-bold text-[#1B3A5C] underline underline-offset-2 hover:text-[#C9A84C]"
          >
            {co.refundPolicyLink}
          </Link>
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="lb-btn-gold w-full h-12 text-sm cursor-pointer disabled:opacity-60"
        >
          {submitting ? co.submitting : co.submitBtn}
        </button>
      </form>
    </div>
  );
}
