"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CertificateDownloadButton } from "@/components/CertificateDownloadButton";

interface AdminCertificate {
  id: string;
  user_id: string;
  module_id: string;
  exam_attempt_id: string | null;
  student_name: string;
  issued_at: string;
  r2_pdf_key: string;
  studentName: string;
  studentEmail: string;
  moduleTitle: string;
  moduleSlug: string;
}

/**
 * Admin → Certificates: read-only list of issued certificates
 * (student, module, issue date). Issuing is automatic on passing the
 * final exam — there is no manual issuing.
 */
export default function AdminCertificatesPage() {
  const [certificates, setCertificates] = useState<AdminCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const res = await fetch("/api/admin/certificates", { cache: "no-store" });
      if (!res.ok) {
        const e = (await res.json().catch(() => ({}))) as { error?: string };
        setError(e.error || "Admin permission required");
        setLoading(false);
        return;
      }
      const d = (await res.json()) as { certificates?: AdminCertificate[] };
      setCertificates(d.certificates ?? []);
      setLoading(false);
    };
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">
          Issued Certificates ({certificates.length})
        </h2>
        <p className="text-xs text-[#5A6B7C]">
          Certificates are issued automatically when a student passes a module&apos;s final exam.
          There is no manual issuing — one certificate per module per student.
        </p>
        {loading ? (
          <p className="text-sm text-[#5A6B7C]">Loading certificates...</p>
        ) : error ? (
          <p className="text-sm font-medium text-red-600">{error}</p>
        ) : certificates.length === 0 ? (
          <p className="text-sm text-[#5A6B7C]">
            No certificates issued yet — the first one appears here when a student passes a final
            exam.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-[#5A6B7C] border-b border-slate-200">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Module</th>
                  <th className="py-2 pr-3">Issued</th>
                  <th className="py-2">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {certificates.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-[#0F2640]">{c.studentName}</p>
                      <p className="text-xs text-[#5A6B7C]">{c.studentEmail}</p>
                    </td>
                    <td className="py-3 pr-3">
                      {c.moduleSlug ? (
                        <Link
                          href={`/modules/${c.moduleSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[#0284C7] hover:underline"
                        >
                          {c.moduleTitle}
                        </Link>
                      ) : (
                        <span className="font-semibold text-[#0F2640]">{c.moduleTitle}</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-[#5A6B7C] font-latin">
                      {new Date(c.issued_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="py-3">
                      <CertificateDownloadButton certificateId={c.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
