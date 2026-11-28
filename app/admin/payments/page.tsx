"use client";

import React, { useEffect, useState } from "react";

interface AdminPayment {
  id: string;
  user_id: string;
  course_ids: string[];
  total_egp: number;
  discount_code: string | null;
  discount_egp: number;
  payment_method: string;
  sender_name: string | null;
  sender_phone: string | null;
  receipt_r2_key: string;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  userName: string;
  userEmail: string;
  courses: Array<{ id: string; title: string }>;
  receiptUrl: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-[#10B981]/15 text-[#047857]",
  rejected: "bg-red-50 text-red-700",
};

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    // Bypass the browser HTTP cache: without no-store the re-fetch after
    // an approve/reject can return the stale list and the reviewed card
    // stays in Pending until the filter is changed.
    const res = await fetch("/api/admin/payments", { cache: "no-store" });
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setError(e.error || "Admin permission required");
      setLoading(false);
      return;
    }
    const d = (await res.json()) as { payments?: AdminPayment[] };
    setPayments(d.payments ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const review = async (id: string, action: "approve" | "reject") => {
    setBusy((b) => ({ ...b, [id]: true }));
    setError(null);
    setMsg(null);
    const note = notes[id] ?? "";
    const res = await fetch("/api/admin/payments/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, adminNote: note }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy((b) => ({ ...b, [id]: false }));
    if (!res.ok) {
      setError(d.error || "Could not review the payment");
      return;
    }
    setMsg(action === "approve" ? "Payment approved — course access granted." : "Payment rejected.");
    // Move the card out of Pending immediately: update the status in local
    // state right away instead of waiting for the re-fetch, so the list
    // reflects the decision at once.
    const nowIso = new Date().toISOString();
    setPayments((ps) =>
      ps.map((p) =>
        p.id === id
          ? {
              ...p,
              status: action === "approve" ? "approved" : "rejected",
              reviewed_at: nowIso,
              admin_note: note || p.admin_note,
            }
          : p
      )
    );
    setNotes((n) => ({ ...n, [id]: "" }));
    await load();
  };

  const visible =
    filter === "all" ? payments : payments.filter((p) => p.status === filter);
  const pendingCount = payments.filter((p) => p.status === "pending").length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-xl bg-[#10B981]/15 px-4 py-3 text-xs font-semibold text-[#047857]">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "pending", "approved", "rejected"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`h-9 px-4 rounded-full text-xs font-bold capitalize cursor-pointer ${
              filter === f
                ? "bg-[#0F2640] text-white"
                : "bg-white border border-slate-200 text-[#5A6B7C]"
            }`}
          >
            {f}
            {f === "pending" && pendingCount > 0 ? ` (${pendingCount})` : ""}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="lb-card p-6 text-sm text-[#5A6B7C]">Loading payments…</div>
      ) : visible.length === 0 ? (
        <div className="lb-card p-8 text-center space-y-2">
          <h2 className="text-base font-bold text-[#0F2640]">No manual payments here</h2>
          <p className="text-sm text-[#5A6B7C]">
            {filter === "pending"
              ? "No payment receipts are waiting for review right now."
              : "No payments match this filter yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((p) => (
            <div key={p.id} className="lb-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-[#0F2640]">
                    {p.userName || p.userEmail || "Unknown buyer"}
                  </p>
                  <p className="text-xs text-[#5A6B7C] font-latin">{p.userEmail}</p>
                  <p className="text-xs text-[#5A6B7C] font-latin mt-1">
                    {p.created_at.slice(0, 19).replace("T", " ")} •{" "}
                    {p.payment_method === "vodafone_cash" ? "Vodafone Cash" : "InstaPay"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${STATUS_STYLES[p.status]}`}
                >
                  {p.status}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-2">
                  <p className="font-bold text-[#0F2640]">Modules</p>
                  <ul className="list-disc ps-5 text-[#1E293B] space-y-1">
                    {p.courses.map((c) => (
                      <li key={c.id}>{c.title}</li>
                    ))}
                  </ul>
                  <p className="text-sm">
                    Amount due:{" "}
                    <span className="font-extrabold font-latin text-[#0F2640]">
                      EGP {p.total_egp}
                    </span>
                  </p>
                  <p className="text-sm text-[#5A6B7C]">
                    Coupon:{" "}
                    {p.discount_code ? (
                      <span className="font-bold text-[#0F2640] font-latin">
                        {p.discount_code} (− EGP {p.discount_egp})
                      </span>
                    ) : (
                      "none"
                    )}
                  </p>
                  <p className="text-sm text-[#5A6B7C]">
                    Sender: {p.sender_name || "—"}
                    {p.sender_phone ? ` • ${p.sender_phone}` : ""}
                  </p>
                  {p.admin_note && (
                    <p className="text-sm text-[#5A6B7C]">
                      Admin note: <span className="text-[#1E293B]">{p.admin_note}</span>
                    </p>
                  )}
                  {p.reviewed_at && (
                    <p className="text-xs text-[#5A6B7C] font-latin">
                      Reviewed {p.reviewed_at.slice(0, 19).replace("T", " ")}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="font-bold text-[#0F2640]">Receipt</p>
                  {p.receiptUrl ? (
                    <>
                      <a href={p.receiptUrl} target="_blank" rel="noopener noreferrer">
                        <img
                          src={p.receiptUrl}
                          alt="Payment receipt"
                          className="max-h-72 w-auto rounded-xl border border-slate-200"
                        />
                      </a>
                      <p>
                        <a
                          href={p.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-[#38BDF8] hover:underline"
                        >
                          Open full receipt in a new tab →
                        </a>
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-red-700">Receipt image could not be loaded.</p>
                  )}
                </div>
              </div>

              {p.status === "pending" && (
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={notes[p.id] ?? ""}
                    onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))}
                    placeholder="Admin note (optional)"
                    className="flex-1 h-10 rounded-xl border border-slate-200 px-3 text-sm"
                  />
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy[p.id]}
                      onClick={() => review(p.id, "approve")}
                      className="lb-btn-gold h-10 px-5 text-xs cursor-pointer disabled:opacity-60"
                    >
                      Approve & unlock
                    </button>
                    <button
                      type="button"
                      disabled={busy[p.id]}
                      onClick={() => review(p.id, "reject")}
                      className="h-10 px-5 text-xs font-bold rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
