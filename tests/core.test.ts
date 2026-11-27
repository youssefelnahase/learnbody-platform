import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
import { pickLocalized, formatDuration } from "@/lib/i18n";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "@/lib/rate-limit";
import { buildWatermarkStamp, watermarkPdfBytes } from "@/lib/pdf-watermark";
import { CATEGORIES } from "@/lib/types";

describe("i18n dictionaries & helpers", () => {
  it("keeps top-level EN and AR keys aligned", () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it("keeps planned curriculum categories summing to 50 topics", () => {
    const total = CATEGORIES.reduce((sum, c) => sum + c.plannedCount, 0);
    expect(total).toBe(50);
  });

  it("falls back to English when Arabic is missing", () => {
    const res = pickLocalized("ar", "Sensation", "");
    expect(res.text).toBe("Sensation");
    expect(res.isFallbackEnglish).toBe(true);
  });

  it("formats durations consistently", () => {
    expect(formatDuration(97, "en")).toBe("1m 37s");
    expect(formatDuration(45, "ar")).toBe("45 ثانية");
  });
});

describe("login rate limiter (5 attempts / 15 min lock)", () => {
  it("locks after 5 failed attempts and clears on success", () => {
    const id = "student@elnahas.pp.ua:1.2.3.4";
    clearLoginRateLimit(id);

    for (let i = 0; i < 4; i++) {
      const res = recordFailedLoginAttempt(id);
      expect(res.locked).toBe(false);
    }

    const fifth = recordFailedLoginAttempt(id);
    expect(fifth.locked).toBe(true);
    expect(checkLoginRateLimit(id).allowed).toBe(false);

    clearLoginRateLimit(id);
    expect(checkLoginRateLimit(id).allowed).toBe(true);
  });
});

describe("PDF watermarking (buyer name + email on every page)", () => {
  it("stamps Latin and mixed Arabic/Latin buyer names safely on multi-page PDFs", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.addPage([595, 842]);
    const raw = await doc.save();

    const stampedLatin = await watermarkPdfBytes(raw, {
      buyerName: "Sara Mohamed",
      buyerEmail: "sara@med.edu.eg",
      downloadedAt: new Date("2026-11-27T12:00:00Z"),
    });
    const loadedLatin = await PDFDocument.load(stampedLatin);
    expect(loadedLatin.getPageCount()).toBe(2);

    const stampInfo = buildWatermarkStamp({
      buyerName: "يوسف النحاس Youssef",
      buyerEmail: "yousef@elnahas.pp.ua",
      downloadedAt: new Date("2026-11-27T12:00:00Z"),
    });
    expect(stampInfo.footerText).toContain("Youssef");
    expect(stampInfo.footerText).toContain("yousef@elnahas.pp.ua");

    const stampedUnicode = await watermarkPdfBytes(raw, {
      buyerName: "يوسف النحاس",
      buyerEmail: "yousef@elnahas.pp.ua",
    });
    expect(stampedUnicode.byteLength).toBeGreaterThan(raw.byteLength);
  });
});
