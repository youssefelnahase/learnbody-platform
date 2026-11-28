/**
 * LearnBody §14 — shared admin UI primitives.
 *
 * One place for the patterns every admin page uses, so the panel looks
 * like one product instead of thirteen separate pages:
 *   - AdminStatusBadge — the same status pill everywhere.
 *   - AdminAccessBadge — the same free-access pill everywhere.
 *   - AdminEmptyState — the same empty state everywhere.
 *   - AdminBreadcrumbs — Admin / Section / Detail on detail pages.
 *
 * Visual system (unchanged): navy #0F2640 / #1B3A5C, gold #C9A84C,
 * cream #F5F0E8, sky #38BDF8, green #10B981. Buttons reuse the global
 * .lb-btn-gold / .lb-btn-outline-navy classes.
 */
import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { AccessLevel, ContentStatus } from "@/lib/types";

const STATUS_STYLES: Record<ContentStatus, string> = {
  published: "bg-[#10B981]/15 text-[#047857]",
  in_review: "bg-amber-100 text-amber-800",
  coming_soon: "bg-[#38BDF8]/15 text-[#0369A1]",
  draft: "bg-slate-200 text-[#5A6B7C]",
};

export function AdminStatusBadge({ status }: { status: ContentStatus }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${STATUS_STYLES[status]}`}
    >
      {status.replace("_", " ")}
    </span>
  );
}

const ACCESS_STYLES: Record<AccessLevel, string> = {
  full: "bg-[#10B981]/15 text-[#047857]",
  video_only: "bg-[#38BDF8]/15 text-[#0369A1]",
  paid: "bg-slate-200 text-[#5A6B7C]",
};

const ACCESS_LABELS: Record<AccessLevel, string> = {
  full: "Free",
  video_only: "Video free",
  paid: "Paid",
};

export function AdminAccessBadge({ level }: { level: AccessLevel }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${ACCESS_STYLES[level]}`}
    >
      {ACCESS_LABELS[level]}
    </span>
  );
}

export function AdminEmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="lb-card p-8 text-center space-y-2">
      <h2 className="text-base font-bold text-[#0F2640]">{title}</h2>
      {hint && <p className="text-sm text-[#5A6B7C]">{hint}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function AdminBreadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-[#5A6B7C]">
      {items.map((item, idx) => (
        <span key={idx} className="flex items-center gap-1">
          {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#5A6B7C]/60" />}
          {item.href ? (
            <Link href={item.href} className="font-semibold text-[#0284C7] hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="font-bold text-[#0F2640]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** Shared class strings for the admin button styles. */
export const ADMIN_BTN_GHOST =
  "inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F2640] hover:bg-slate-100 cursor-pointer";
export const ADMIN_BTN_DANGER =
  "inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer";
export const ADMIN_BTN_DANGER_ICON =
  "p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer";
export const ADMIN_INPUT =
  "h-10 rounded-xl border border-slate-200 px-3 text-sm";
export const ADMIN_SELECT =
  "h-10 rounded-xl border border-slate-200 px-3 text-sm";
