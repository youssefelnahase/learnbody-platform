"use client";

import React, { useEffect, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import type { MediaAsset } from "@/lib/types";

export default function AdminMediaPage() {
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [r2Objects, setR2Objects] = useState<Array<{ key: string; size: number }>>([]);
  const [fileType, setFileType] = useState<"video" | "audio" | "subtitle" | "pdf" | "image">("video");
  const [lessonSlug, setLessonSlug] = useState("sensation");
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/admin/media");
    if (res.ok) {
      const data = (await res.json()) as {
        media?: MediaAsset[];
        r2Objects?: Array<{ key: string; size: number }>;
      };
      setMedia(data.media ?? []);
      setR2Objects(data.r2Objects ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setMsg(null);

    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("fileType", fileType);
      fd.append("lessonSlug", lessonSlug);
      await fetch("/api/admin/media", { method: "POST", body: fd });
    }

    setUploading(false);
    setMsg(`Uploaded ${files.length} file(s) to private R2 bucket (learnbody-videos).`);
    await load();
  };

  const handleDelete = async (id: string, r2Key: string) => {
    if (!confirm(`Delete ${r2Key} from R2?`)) return;
    await fetch(`/api/admin/media?id=${id}&r2Key=${encodeURIComponent(r2Key)}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="lb-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F2640]">
          Upload to Private Cloudflare R2 (`learnbody-videos`)
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={fileType}
            onChange={(e) => setFileType(e.target.value as any)}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="video">Video (.mp4)</option>
            <option value="pdf">Summary PDF (.pdf)</option>
            <option value="subtitle">Subtitles (.vtt)</option>
            <option value="audio">Arabic Dub Audio (.mp3/.m4a)</option>
            <option value="image">Image / Thumbnail</option>
          </select>

          <input
            type="text"
            value={lessonSlug}
            onChange={(e) => setLessonSlug(e.target.value)}
            placeholder="Folder / Lesson slug"
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm"
          />

          <label className="lb-btn-gold h-10 px-5 text-xs inline-flex items-center gap-2 cursor-pointer">
            <Upload className="h-4 w-4" />
            <span>{uploading ? "Uploading..." : "Select Files (Bulk Upload)"}</span>
            <input
              type="file"
              multiple
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
          </label>
        </div>
        {msg && <p className="text-xs font-semibold text-[#10B981]">{msg}</p>}
      </div>

      <div className="lb-card p-6 space-y-4 overflow-x-auto">
        <h2 className="text-base font-bold text-[#0F2640]">
          Registered Media Assets ({media.length}) • Live R2 Objects ({r2Objects.length})
        </h2>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-[#5A6B7C]">
              <th className="py-2.5 pr-4">Title</th>
              <th className="py-2.5 pr-4">Type</th>
              <th className="py-2.5 pr-4">R2 Object Key</th>
              <th className="py-2.5 pr-4">Size</th>
              <th className="py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {media.map((m) => (
              <tr key={m.id}>
                <td className="py-3 pr-4 font-bold text-[#0F2640]">{m.title}</td>
                <td className="py-3 pr-4 text-xs uppercase font-bold text-[#0284C7]">
                  {m.file_type}
                </td>
                <td className="py-3 pr-4 text-xs font-latin text-[#5A6B7C]">{m.r2_key}</td>
                <td className="py-3 pr-4 text-xs font-latin text-[#5A6B7C]">
                  {m.size_bytes ? `${(m.size_bytes / 1024).toFixed(1)} KB` : "—"}
                </td>
                <td className="py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id, m.r2_key)}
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
