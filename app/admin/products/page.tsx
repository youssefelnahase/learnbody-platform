"use client";

import React, { useEffect, useState } from "react";
import type { ContentStatus, Course } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/types";

export default function AdminProductsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/courses");
      if (!res.ok) throw new Error(`Failed to load products (${res.status})`);
      const data = (await res.json()) as { courses?: Course[] };
      setCourses(data.courses ?? []);
    } catch {
      setLoadError("Could not load products. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateProduct = async (
    course: Course,
    patch: { price_egp?: number; old_price_egp?: number | null; status?: ContentStatus }
  ) => {
    setSavingId(course.id);
    setMsg(null);
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: course.id, ...patch }),
    });
    setSavingId(null);
    if (res.ok) {
      setMsg(`Updated pricing/status for ${course.title_en}`);
      await load();
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl bg-[#10B981]/15 px-4 py-2.5 text-xs font-semibold text-[#047857]">
          {msg}
        </div>
      )}

      <div className="lb-card p-6 overflow-x-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F2640]">
            Products Pricing, Discounts & Availability
          </h2>
          <p className="text-xs text-[#5A6B7C]">
            Leave Old Price empty to show no discount (default).
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-[#5A6B7C]">Loading products...</p>
        ) : loadError ? (
          <div className="space-y-3">
            <p className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {loadError}
            </p>
            <button
              type="button"
              onClick={load}
              className="lb-btn-gold h-9 px-4 text-xs cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : courses.length === 0 ? (
          <p className="text-sm text-[#5A6B7C]">
            No products yet — create a course first in /admin/courses.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
              <th className="py-2.5 pr-4">Product / Course</th>
              <th className="py-2.5 pr-4">Price (EGP)</th>
              <th className="py-2.5 pr-4">Old Price (Discount)</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {courses.map((c) => (
              <ProductRow
                key={c.id}
                course={c}
                saving={savingId === c.id}
                onSave={(patch) => updateProduct(c, patch)}
              />
            ))}
          </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ProductRow({
  course,
  saving,
  onSave,
}: {
  course: Course;
  saving: boolean;
  onSave: (patch: { price_egp?: number; old_price_egp?: number | null; status?: ContentStatus }) => void;
}) {
  const [price, setPrice] = useState(course.price_egp);
  const [oldPrice, setOldPrice] = useState(course.old_price_egp ? String(course.old_price_egp) : "");
  const [status, setStatus] = useState<ContentStatus>(course.status);

  return (
    <tr>
      <td className="py-3 pr-4">
        <p className="font-bold text-[#0F2640]">{course.title_en}</p>
        <p className="text-xs text-[#5A6B7C]">{CATEGORY_LABELS[course.category]}</p>
      </td>
      <td className="py-3 pr-4">
        <input
          type="number"
          min={0}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
          className="w-24 h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-latin"
        />
      </td>
      <td className="py-3 pr-4">
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            placeholder="None"
            value={oldPrice}
            onChange={(e) => setOldPrice(e.target.value)}
            className="w-24 h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-latin"
          />
          {oldPrice && (
            <button
              type="button"
              onClick={() => {
                setOldPrice("");
                onSave({ price_egp: price, old_price_egp: null, status });
              }}
              className="text-[11px] text-red-600 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </td>
      <td className="py-3 pr-4">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ContentStatus)}
          className="h-9 rounded-lg border border-slate-200 px-2 text-xs"
        >
          <option value="draft">Draft</option>
          <option value="in_review">In Review</option>
          <option value="coming_soon">Coming Soon</option>
          <option value="published">Published</option>
        </select>
      </td>
      <td className="py-3 text-right">
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            onSave({
              price_egp: price,
              old_price_egp: oldPrice ? Number(oldPrice) : null,
              status,
            })
          }
          className="lb-btn-gold h-8 px-4 text-xs cursor-pointer disabled:opacity-60"
        >
          {saving ? "..." : "Save"}
        </button>
      </td>
    </tr>
  );
}
