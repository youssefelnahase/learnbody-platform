"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [waitlist, setWaitlist] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/orders")
      .then(async (r) => {
        if (!r.ok) {
          const e = (await r.json().catch(() => ({}))) as { error?: string };
          setError(e.error || "Owner permission required");
          return;
        }
        const d = (await r.json()) as { orders?: any[]; waitlist?: any[] };
        setOrders(d.orders ?? []);
        setWaitlist(d.waitlist ?? []);
      });
  }, []);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Orders */}
      <div className="lb-card p-6 space-y-4 overflow-x-auto">
        <h2 className="text-base font-bold text-[#0F2640]">Orders & Manual Grants ({orders.length})</h2>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
              <th className="py-2.5 pr-4">Student</th>
              <th className="py-2.5 pr-4">Course</th>
              <th className="py-2.5 pr-4">Amount</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="py-3 pr-4">
                  <p className="font-bold text-[#0F2640]">{o.studentName || o.studentEmail}</p>
                  <p className="text-xs text-[#5A6B7C] font-latin">{o.studentEmail}</p>
                </td>
                <td className="py-3 pr-4 text-xs">{o.courseTitle}</td>
                <td className="py-3 pr-4 font-bold font-latin">EGP {o.price_paid_egp}</td>
                <td className="py-3 pr-4">
                  <span className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                    {o.status}
                  </span>
                </td>
                <td className="py-3 text-xs font-latin text-[#5A6B7C]">
                  {o.purchased_at.slice(0, 10)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Waitlist Signups */}
      <div className="lb-card p-6 space-y-4 overflow-x-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2640]">Waitlist Requests ({waitlist.length})</h2>
          <a
            href="/api/admin/orders?export=waitlist"
            className="lb-btn-outline-navy h-9 px-4 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </a>
        </div>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
              <th className="py-2.5 pr-4">Email</th>
              <th className="py-2.5 pr-4">Course / Topic</th>
              <th className="py-2.5 pr-4">Locale</th>
              <th className="py-2.5">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {waitlist.map((w) => (
              <tr key={w.id}>
                <td className="py-3 pr-4 font-bold text-[#0F2640] font-latin">{w.email}</td>
                <td className="py-3 pr-4 text-xs font-latin">{w.product_or_course}</td>
                <td className="py-3 pr-4 text-xs uppercase">{w.locale}</td>
                <td className="py-3 text-xs font-latin text-[#5A6B7C]">
                  {w.created_at.slice(0, 10)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
