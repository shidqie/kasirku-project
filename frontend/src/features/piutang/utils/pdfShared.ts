import type { jsPDF } from "jspdf";


export type Rgb = [number, number, number];

// A4 (mm)
export const PAGE_WIDTH = 210;
export const PAGE_HEIGHT = 297;
export const MARGIN_X = 14;
export const MARGIN_TOP = 14;
export const MARGIN_BOTTOM = 16;
export const RIGHT_X = PAGE_WIDTH - MARGIN_X;

// Colors
export const NEUTRAL: Rgb = [35, 38, 42];
export const MUTED: Rgb = [108, 114, 122];
export const DANGER: Rgb = [185, 28, 28];
export const LINE_LIGHT: Rgb = [208, 212, 217];
export const HEAD_BG: Rgb = [240, 242, 245];

// WinAnsi mapping
const WIN_ANSI_MAP: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83,
  0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89,
  0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
  0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

export function txt(input: string): string {
  return Array.from(input, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code <= 0xff
      ? ch
      : String.fromCharCode(WIN_ANSI_MAP[code] ?? 0x3f);
  }).join("");
}

export function finalYOf(doc: unknown, fallback: number): number {
  return (doc as { lastAutoTable?: { finalY?: number } })
    .lastAutoTable?.finalY ?? fallback;
}

export function slug(text: string, fallback = "pelanggan"): string {
  return (
    text.toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || fallback
  );
}

export function tanggalFileWib(): string {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
}

// Shared table style
export const tableStyleBase = {
  theme: "grid" as const,
  margin: {
    left: MARGIN_X,
    right: MARGIN_X,
    top: MARGIN_TOP,
    bottom: MARGIN_BOTTOM,
  },
  rowPageBreak: "avoid" as const,
  styles: {
    font: "helvetica",
    fontSize: 9,
    cellPadding: 1.8,
    textColor: NEUTRAL,
    lineColor: LINE_LIGHT,
    lineWidth: 0.1,
  },
  headStyles: {
    fillColor: HEAD_BG,
    textColor: NEUTRAL,
    fontStyle: "bold" as const,
    lineWidth: 0.1,
  },
  footStyles: {
    fillColor: [255, 255, 255] as Rgb,
    textColor: NEUTRAL,
    fontStyle: "bold" as const,
    lineWidth: 0.1,
  },
};

export type AksiPdf = "download" | "preview" | "print" | "none";

/** Simpan/buka PDF sesuai aksi; dokumen yang sama dipakai untuk pratinjau, cetak, atau unduh. */
export function jalankanAksiPdf(
  doc: jsPDF,
  fileName: string,
  aksi: AksiPdf = "download",
): { fileName: string; blob: Blob; blobUrl?: string } {
  if (aksi === "print") doc.autoPrint();
  const blob = doc.output("blob");
  if (aksi === "download") {
    doc.save(fileName);
    return { fileName, blob };
  }
  if (aksi === "none") return { fileName, blob };

  const blobUrl = URL.createObjectURL(blob);
  window.open(blobUrl, "_blank", "noopener,noreferrer");
  return { fileName, blob, blobUrl };
}

/** Unduh Blob apa pun (mis. arsip ZIP berisi PDF per pelanggan). */
export function unduhBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
