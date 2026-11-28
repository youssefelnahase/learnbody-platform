"use client";

import React, { useEffect, useState } from "react";
import { Check, Trash2, X } from "lucide-react";

export default function AdminSettingsPage() {
  const [defaultPrice, setDefaultPrice] = useState(75);
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);
  const [blogUrl, setBlogUrl] = useState("https://blog.elnahas.pp.ua");
  const [vodafoneCashNumber, setVodafoneCashNumber] = useState("01000000000");
  const [instapayNumber, setInstapayNumber] = useState("01000000000");
  const [admins, setAdmins] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [editorEmail, setEditorEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/admin/settings");
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setError(e.error || "Owner permission required");
      return;
    }
    const d = (await res.json()) as {
      settings?: Array<{ key: string; value: unknown }>;
      admins?: any[];
      reviews?: any[];
      auditLogs?: any[];
    };
    const map = new Map((d.settings ?? []).map((s: any) => [s.key, s.value]));
    if (map.has("default_price_egp")) setDefaultPrice(Number(map.get("default_price_egp")));
    if (map.has("payments_enabled")) setPaymentsEnabled(Boolean(map.get("payments_enabled")));
    if (typeof map.get("blog_url") === "string") setBlogUrl(String(map.get("blog_url")));
    if (typeof map.get("vodafone_cash_number") === "string")
      setVodafoneCashNumber(String(map.get("vodafone_cash_number")));
    if (typeof map.get("instapay_number") === "string")
      setInstapayNumber(String(map.get("instapay_number")));
    setAdmins(d.admins ?? []);
    setReviews(d.reviews ?? []);
    setAuditLogs(d.auditLogs ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setError(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        default_price_egp: Number(defaultPrice),
        payments_enabled: paymentsEnabled,
        blog_url: blogUrl,
        vodafone_cash_number: vodafoneCashNumber.trim(),
        instapay_number: instapayNumber.trim(),
      }),
    });
    if (res.ok) {
      setMsg("Settings updated.");
      await load();
    } else {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setError(e.error || "Failed to update settings");
    }
  };

  const handleAddEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setError(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_editor", email: editorEmail }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(d.error || "Could not add editor");
      return;
    }
    setEditorEmail("");
    setMsg("Editor role granted.");
    await load();
  };

  const handleRemoveEditor = async (userId: string) => {
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove_editor", userId }),
    });
    await load();
  };

  const handleModerateReview = async (reviewId: string, approve: boolean) => {
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "moderate_review", reviewId, approve }),
    });
    await load();
  };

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

      {/* Platform Settings */}
      <form onSubmit={handleSaveSettings} className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">Platform Configuration</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#5A6B7C]">Default Module Price (EGP)</label>
            <input
              type="number"
              min={0}
              value={defaultPrice}
              onChange={(e) => setDefaultPrice(Number(e.target.value))}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#5A6B7C]">Blog URL</label>
            <input
              type="url"
              value={blogUrl}
              onChange={(e) => setBlogUrl(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F2640]">
              <input
                type="checkbox"
                checked={paymentsEnabled}
                onChange={(e) => setPaymentsEnabled(e.target.checked)}
              />
              <span>Live Payment Checkout Enabled</span>
            </label>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#5A6B7C]">
              Vodafone Cash number (shown on checkout)
            </label>
            <input
              type="text"
              value={vodafoneCashNumber}
              onChange={(e) => setVodafoneCashNumber(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#5A6B7C]">
              InstaPay number (shown on checkout)
            </label>
            <input
              type="text"
              value={instapayNumber}
              onChange={(e) => setInstapayNumber(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin"
            />
          </div>
        </div>
        <p className="text-xs text-[#5A6B7C]">
          These are the numbers buyers pay to. Replace the placeholder numbers above with your
          real Vodafone Cash and InstaPay numbers — they appear on the checkout page.
        </p>
        <button type="submit" className="lb-btn-gold h-10 px-5 text-xs cursor-pointer">
          Save Settings
        </button>
      </form>

      {/* Admins & Editors */}
      <div className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">Admin Roles (Owner & Editors)</h2>
        <form onSubmit={handleAddEditor} className="flex gap-2 max-w-md">
          <input
            type="email"
            required
            value={editorEmail}
            onChange={(e) => setEditorEmail(e.target.value)}
            placeholder="Registered user email to add as Editor"
            className="flex-1 h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <button type="submit" className="lb-btn-gold h-10 px-4 text-xs cursor-pointer">
            Add Editor
          </button>
        </form>

        <div className="divide-y divide-slate-100">
          {admins.map((a) => (
            <div key={a.id} className="py-2.5 flex items-center justify-between text-sm">
              <div>
                <p className="font-bold text-[#0F2640]">{a.email}</p>
                <p className="text-xs text-[#5A6B7C] capitalize">{a.role}</p>
              </div>
              {a.role !== "owner" && (
                <button
                  type="button"
                  onClick={() => handleRemoveEditor(a.user_id)}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Reviews Moderation */}
      {reviews.length > 0 && (
        <div className="lb-card p-6 space-y-3">
          <h2 className="text-base font-bold text-[#0F2640]">Student Reviews Moderation</h2>
          <div className="divide-y divide-slate-100">
            {reviews.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-bold text-[#0F2640]">
                    {r.reviewer_name} • {r.rating}/5
                  </p>
                  <p className="text-[#5A6B7C] mt-0.5">{r.review_text}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleModerateReview(r.id, true)}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      r.is_approved ? "bg-[#10B981] text-white" : "border border-slate-200 text-[#10B981]"
                    }`}
                    title="Approve"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateReview(r.id, false)}
                    className="p-1.5 rounded-lg border border-slate-200 text-red-500 cursor-pointer"
                    title="Hide"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit Log */}
      <div className="lb-card p-6 space-y-3 overflow-x-auto">
        <h2 className="text-base font-bold text-[#0F2640]">Recent Audit Log</h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#5A6B7C] uppercase">
              <th className="py-2 pr-4">Time</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Action</th>
              <th className="py-2">Entity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {auditLogs.map((log) => (
              <tr key={log.id}>
                <td className="py-2 pr-4 font-latin text-[#5A6B7C]">
                  {log.created_at.slice(0, 19).replace("T", " ")}
                </td>
                <td className="py-2 pr-4 capitalize">{log.actor_role}</td>
                <td className="py-2 pr-4 font-bold text-[#0F2640]">{log.action}</td>
                <td className="py-2 font-latin text-[#5A6B7C]">
                  {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}...)` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
