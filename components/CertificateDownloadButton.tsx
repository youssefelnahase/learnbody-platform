"use client";

import React, { useState } from "react";
import { Download } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";

/**
 * Download button for a certificate PDF. The PDF lives in the private
 * R2 bucket, so the button fetches a short-lived signed URL from
 * GET /api/certificates/[id]/download (which checks the certificate
 * belongs to the requesting user) and opens it in a new tab.
 */
export function CertificateDownloadButton({
  certificateId,
  label,
  className,
}: {
  certificateId: string;
  label?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const handleDownload = async () => {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch(`/api/certificates/${certificateId}/download`);
      if (!res.ok) {
        setError(true);
        return;
      }
      const data = (await res.json()) as { downloadUrl?: string };
      if (data.downloadUrl) {
        window.open(data.downloadUrl, "_blank", "noopener");
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleDownload}
        disabled={busy}
        className={
          className ??
          "lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        }
      >
        <Download className="h-4 w-4" />
        {busy ? t.exam.preparingDownload : label ?? t.exam.downloadCertificate}
      </button>
      {error && <span className="text-xs font-medium text-red-600">{t.exam.downloadFailed}</span>}
    </span>
  );
}
