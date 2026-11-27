import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export interface PdfWatermarkOptions {
  buyerName: string;
  buyerEmail: string;
  downloadedAt?: Date;
}

/**
 * Strips non-WinAnsi characters safely when falling back to StandardFonts,
 * ensuring Arabic or Unicode buyer names never cause a pdf-lib encoding crash.
 */
export function sanitizeWinAnsiText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildWatermarkStamp(options: PdfWatermarkOptions): {
  footerText: string;
  diagonalText: string;
} {
  const cleanName = sanitizeWinAnsiText(options.buyerName || "");
  const cleanEmail = sanitizeWinAnsiText(options.buyerEmail || "");
  const dateStr = (options.downloadedAt ?? new Date()).toISOString().slice(0, 10);

  const identity = cleanName ? `${cleanName} (${cleanEmail})` : cleanEmail;

  return {
    footerText: `LearnBody — Licensed to: ${identity} • ${dateStr} • learn.elnahas.pp.ua`,
    diagonalText: `${cleanName ? `${cleanName} • ` : ""}${cleanEmail}`,
  };
}

/**
 * Stamps the buyer's name and email onto every page of an uploaded PDF:
 * 1) Subtle diagonal watermark across the center of each page.
 * 2) Clean navy-and-gold footer stamp at the bottom of each page.
 */
export async function watermarkPdfBytes(
  pdfBytes: Uint8Array,
  options: PdfWatermarkOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const { footerText, diagonalText } = buildWatermarkStamp(options);
  const pages = pdfDoc.getPages();

  const navy = rgb(27 / 255, 58 / 255, 92 / 255);
  const gold = rgb(201 / 255, 168 / 255, 76 / 255);
  const muted = rgb(90 / 255, 107 / 255, 124 / 255);

  for (const page of pages) {
    const { width, height } = page.getSize();

    // Subtle diagonal watermark
    const diagSize = Math.max(14, Math.min(24, width / 26));
    const diagWidth = boldFont.widthOfTextAtSize(diagonalText, diagSize);
    page.drawText(diagonalText, {
      x: Math.max(24, (width - diagWidth * 0.7) / 2),
      y: height * 0.44,
      size: diagSize,
      font: boldFont,
      color: navy,
      opacity: 0.08,
      rotate: degrees(30),
    });

    // Bottom footer rule and license stamp
    page.drawLine({
      start: { x: 32, y: 26 },
      end: { x: width - 32, y: 26 },
      thickness: 0.75,
      color: gold,
      opacity: 0.65,
    });

    const footerSize = 8.5;
    page.drawText(footerText, {
      x: 32,
      y: 14,
      size: footerSize,
      font,
      color: muted,
      opacity: 0.9,
    });
  }

  return pdfDoc.save();
}
