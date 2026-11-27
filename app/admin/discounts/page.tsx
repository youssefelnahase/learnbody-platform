"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Discount } from "@/lib/types";

export default function AdminDiscountsPage() {
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [code, setCode] = useState("");
  const [pctOff, setPctOff] = useState(20);
  const [maxUses, setMaxUses] = useState("");
  const [validTo, setValidTo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/admin/discounts");
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      setError(e.error || "Owner permission required");
      return;
    }
    const d = (await res.json()) as { discounts?: Discount[] };
    setDiscounts(d.discounts ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/discounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        pct_off: Number(pctOff),
        max_uses: maxUses ? Number(maxUses) : null,
        valid_to: validTo ? new Date(validTo).toISOString() : null,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setError(err.error || "Failed to create discount");
      return;
    }
    setCode("");
    setMaxUses("");
    setValidTo("");
    await load();
  };

  const handleToggle = async (id: string, current: boolean) => {
    await fetch("/api/admin/discounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_active: !current }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/admin/discounts?id=${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleCreate} className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">Create Discount Code</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Code (e.g. LAUNCH25)"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin uppercase"
          />
          <input
            type="number"
            min={1}
            max={100}
            required
            value={pctOff}
            onChange={(e) => setPctOff(Number(e.target.value))}
            placeholder="% Off"
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin"
          />
          <input
            type="number"
            min={1}
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            placeholder="Max uses (optional)"
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm font-latin"
          />
          <input
            type="date"
            value={validTo}
            onChange={(e) => setValidTo(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />
        </div>
        <button type="submit" className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
          <Plus className="h-4 w-4" />
          <span>Create Code</span>
        </button>
      </form>

      <div className="lb-card p-6 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
              <th className="py-2.5 pr-4">Code</th>
              <th className="py-2.5 pr-4">Discount</th>
              <th className="py-2.5 pr-4">Uses</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {discounts.map((d) => (
              <tr key={d.id}>
                <td className="py-3 pr-4 font-extrabold text-[#0F2640] font-latin">{d.code}</td>
                <td className="py-3 pr-4 font-latin">{d.pct_off}% off</td>
                <td className="py-3 pr-4 font-latin">
                  {d.uses} / {d.max_uses ?? "∞"}
                </td>
                <td className="py-3 pr-4">
                  <button
                    type="button"
                    onClick={() => handleToggle(d.id, d.is_active)}
                    className={`rounded-full px-3 py-0.5 text-xs font-bold cursor-pointer ${
                      d.is_active ? "bg-[#10B981]/15 text-[#047857]" : "bg-slate-200 text-[#5A6B7C]"
                    }`}
                  >
                    {d.is_active ? "Active" : "Paused"}
                  </button>
                </td>
                <td className="py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(d.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
