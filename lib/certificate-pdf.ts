import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { sanitizeWinAnsiText } from "@/lib/pdf-watermark";
import { certificateCode } from "@/lib/exam";

/**
 * LearnBody v3.0 Phase 3 — certificate PDF (server-side, pdf-lib).
 *
 * Generated once when a student passes a module's final exam, stored
 * in the private R2 bucket, and served by short-lived signed URL.
 *
 * Drawn with text + rules + shapes ONLY: navy (#1B3A5C / #0F2640) +
 * gold (#C9A84C) + cream (#F5F0E8), with a drawn "L" mark. No images
 * are embedded (none are available in the Workers runtime), and the
 * retired circular emblem is never drawn here.
 *
 * StandardFonts (WinAnsi) is used, so any name that does not survive
 * sanitising must already have been replaced by the caller via
 * certificateDisplayName() — a blank or Arabic-only name must never
 * reach this function.
 */
export interface CertificatePdfParams {
  studentName: string;
  moduleTitle: string;
  issuedAt: Date | string;
  certificateId: string;
}

const NAVY = rgb(27 / 255, 58 / 255, 92 / 255);
const NAVY_DARK = rgb(15 / 255, 38 / 255, 64 / 255);
const GOLD = rgb(201 / 255, 168 / 255, 76 / 255);
const CREAM = rgb(245 / 255, 240 / 255, 232 / 255);
const MUTED = rgb(90 / 255, 107 / 255, 124 / 255);
const INK = rgb(30 / 255, 41 / 255, 59 / 255);

function centerX(pageWidth: number, font: { widthOfTextAtSize(t: string, s: number): number }, text: string, size: number): number {
  return Math.max(0, (pageWidth - font.widthOfTextAtSize(text, size)) / 2);
}

export async function buildCertificatePdf(params: CertificatePdfParams): Promise<Uint8Array> {
  const studentName = sanitizeWinAnsiText(params.studentName) || "LearnBody Student";
  const moduleTitle = sanitizeWinAnsiText(params.moduleTitle) || "LearnBody Module";
  const issued = params.issuedAt instanceof Date ? params.issuedAt : new Date(params.issuedAt);
  const dateStr = issued.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const code = certificateCode(params.certificateId, issued);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`LearnBody Certificate — ${moduleTitle}`);
  pdfDoc.setAuthor("LearnBody");
  pdfDoc.setSubject(`Certificate of completion: ${moduleTitle}`);

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4.
  const page = pdfDoc.addPage([841.89, 595.28]);
  const { width, height } = page.getSize();

  // Cream background.
  page.drawRectangle({ x: 0, y: 0, width, height, color: CREAM });

  // Navy header band.
  page.drawRectangle({ x: 0, y: height - 92, width, height: 92, color: NAVY_DARK });
  page.drawRectangle({ x: 0, y: height - 96, width, height: 4, color: GOLD });

  // Drawn "L" mark in a gold square (the LearnBody L icon, drawn —
  // never the retired circular emblem, and no embedded image).
  const markX = 48;
  const markY = height - 76;
  page.drawRectangle({ x: markX, y: markY, width: 44, height: 44, color: GOLD });
  page.drawText("L", {
    x: markX + 13,
    y: markY + 8,
    size: 30,
    font: bold,
    color: NAVY_DARK,
  });
  page.drawText("LearnBody", {
    x: markX + 58,
    y: markY + 24,
    size: 22,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText("Learn your body, in 60 seconds.", {
    x: markX + 58,
    y: markY + 6,
    size: 10,
    font,
    color: rgb(184 / 255, 198 / 255, 212 / 255),
  });

  // Double gold frame.
  page.drawRectangle({
    x: 20, y: 20, width: width - 40, height: height - 20 - 92 - 8,
    borderColor: GOLD, borderWidth: 1.5,
  });
  page.drawRectangle({
    x: 26, y: 26, width: width - 52, height: height - 26 - 92 - 14,
    borderColor: GOLD, borderWidth: 0.5,
  });

  const bodyTop = height - 96 - 44;

  page.drawText("CERTIFICATE OF COMPLETION", {
    x: centerX(width, bold, "CERTIFICATE OF COMPLETION", 26),
    y: bodyTop,
    size: 26,
    font: bold,
    color: NAVY_DARK,
  });

  const certLine = "This certifies that";
  page.drawText(certLine, {
    x: centerX(width, font, certLine, 13),
    y: bodyTop - 36,
    size: 13,
    font,
    color: MUTED,
  });

  // Student name, large, with a gold rule under it.
  const nameSize = studentName.length > 28 ? 26 : 32;
  page.drawText(studentName, {
    x: centerX(width, bold, studentName, nameSize),
    y: bodyTop - 78,
    size: nameSize,
    font: bold,
    color: NAVY,
  });
  const nameWidth = bold.widthOfTextAtSize(studentName, nameSize);
  const ruleX = (width - nameWidth) / 2;
  page.drawLine({
    start: { x: Math.max(60, ruleX - 20), y: bodyTop - 88 },
    end: { x: Math.min(width - 60, ruleX + nameWidth + 20), y: bodyTop - 88 },
    thickness: 1.25,
    color: GOLD,
  });

  const completedLine = "has successfully completed the";
  page.drawText(completedLine, {
    x: centerX(width, font, completedLine, 13),
    y: bodyTop - 118,
    size: 13,
    font,
    color: MUTED,
  });

  const moduleSize = moduleTitle.length > 40 ? 18 : 22;
  page.drawText(moduleTitle, {
    x: centerX(width, bold, moduleTitle, moduleSize),
    y: bodyTop - 150,
    size: moduleSize,
    font: bold,
    color: NAVY,
  });

  const moduleSuffix = "module on LearnBody";
  page.drawText(moduleSuffix, {
    x: centerX(width, font, moduleSuffix, 13),
    y: bodyTop - 176,
    size: 13,
    font,
    color: MUTED,
  });

  // Footer: issue date (left) + certificate id (right).
  const footerY = 44;
  page.drawText(`Issued on ${sanitizeWinAnsiText(dateStr)}`, {
    x: 48,
    y: footerY,
    size: 10,
    font,
    color: MUTED,
  });
  const codeText = `Certificate ID: ${code}`;
  page.drawText(codeText, {
    x: width - 48 - font.widthOfTextAtSize(codeText, 10),
    y: footerY,
    size: 10,
    font,
    color: MUTED,
  });
  const siteText = "learn.elnahas.pp.ua";
  page.drawText(siteText, {
    x: centerX(width, font, siteText, 10),
    y: footerY,
    size: 10,
    font: bold,
    color: GOLD,
  });

  return pdfDoc.save();
}
