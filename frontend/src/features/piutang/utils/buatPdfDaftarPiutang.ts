import { formatAngka, formatRupiah } from "@/lib/format";
import { hari, jam, tgl } from "../components/KasbonDetailDrawer";
import type { PiutangSummaryItem } from "../types";
import {
  DANGER,
  LINE_LIGHT,
  MARGIN_TOP,
  MARGIN_X,
  MUTED,
  NEUTRAL,
  PAGE_HEIGHT,
  RIGHT_X,
  tableStyleBase,
  tanggalFileWib,
  txt,
  type Rgb,
} from "./pdfShared";

/* ------------------------------ Konfigurasi ------------------------------ */

/** Nama aplikasi yang tampil di header & footer. Sesuaikan. */
const APP_NAME = "Nama Aplikasi";
/** Letakkan file logo (PNG/JPG) di folder /public agar bisa diambil di sini. */
const LOGO_URL = "/logo.png";

const BRAND: Rgb = [30, 64, 175];
const WHITE: Rgb = [255, 255, 255];
const SUCCESS: Rgb = [21, 128, 61];
const WARNING: Rgb = [180, 83, 9];

export interface BuatPdfDaftarPiutangInput {
  items: PiutangSummaryItem[];
  /** Total sisa seluruh piutang (mengikuti data, bukan hasil filter). */
  totalSisa: number;
  /** Keterangan filter/pencarian yang sedang aktif, dicetak di bawah header. */
  keterangan?: string;
}

/* -------------------------------- Helper -------------------------------- */

interface LogoData {
  data: string;
  format: "PNG" | "JPEG" | "WEBP";
  w: number;
  h: number;
}

/** Ambil logo sebagai data URL. Mengembalikan null bila gagal (ada fallback). */
async function muatLogo(url: string): Promise<LogoData | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
    const dim = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => reject(new Error("Logo tidak bisa dibaca"));
      img.src = data;
    });
    const mime = blob.type.toLowerCase();
    // jsPDF tidak mendukung SVG; pakai PNG/JPG/WEBP.
    const format = mime.includes("jpeg") || mime.includes("jpg")
      ? "JPEG"
      : mime.includes("webp")
        ? "WEBP"
        : mime.includes("png")
          ? "PNG"
          : null;
    if (!format) return null;
    return { data, format, ...dim };
  } catch {
    return null;
  }
}

/** Status ringkas per pelanggan, sama istilahnya dengan detail kasbon. */
function statusPelanggan(p: PiutangSummaryItem): string {
  if (p.totalSisa <= 0) return "Lunas";
  return p.totalPiutang - p.totalSisa > 0 ? "Cicilan" : "Belum Lunas";
}

type Align = "left" | "center" | "right";
const KOLOM_ALIGN: Align[] = ["center", "left", "left", "right", "right", "right", "center", "center"];

/**
 * PDF daftar piutang: ringkasan seluruh pelanggan pada halaman /piutang.
 * Semua data yang tampil di tabel (setelah filter) ikut tercetak.
 */
export async function buatPdfDaftarPiutang(
  input: BuatPdfDaftarPiutangInput,
): Promise<void> {
  // Dynamic import: jspdf hanya dimuat saat tombol Unduh PDF diklik.
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const { items, totalSisa, keterangan } = input;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = RIGHT_X - MARGIN_X;
  const nowIso = new Date().toISOString();
  const fileDate = tanggalFileWib();
  const cetakLabel = `${hari(nowIso)}, ${tgl(nowIso)} ${jam(nowIso)} WIB`;

  const logo = await muatLogo(LOGO_URL);

  const setText = (c: Rgb) => doc.setTextColor(c[0], c[1], c[2]);
  const setFill = (c: Rgb) => doc.setFillColor(c[0], c[1], c[2]);
  const setDraw = (c: Rgb) => doc.setDrawColor(c[0], c[1], c[2]);
  const hairline = (x1: number, y1: number, x2: number, y2: number, w = 0.2, c: Rgb = LINE_LIGHT) => {
    setDraw(c);
    doc.setLineWidth(w);
    doc.line(x1, y1, x2, y2);
  };

  let y = MARGIN_TOP;

  /* --------------------------- Header dokumen --------------------------- */
  const logoH = 10;
  let brandTextX = MARGIN_X;

  if (logo) {
    const ratio = logo.w / logo.h;
    const logoW = Math.min(logoH * ratio, 30);
    const h = logoW / ratio;
    doc.addImage(logo.data, logo.format, MARGIN_X, y, logoW, h);
    brandTextX = MARGIN_X + logoW + 3;
  } else {
    // Fallback: kotak kecil berisi inisial aplikasi.
    setFill(BRAND);
    doc.roundedRect(MARGIN_X, y, logoH, logoH, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    setText(WHITE);
    doc.text(txt(APP_NAME.charAt(0).toUpperCase()), MARGIN_X + logoH / 2, y + logoH / 2 + 1.7, {
      align: "center",
    });
    brandTextX = MARGIN_X + logoH + 3;
  }

  // Nama aplikasi (kiri)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  setText(NEUTRAL);
  doc.text(txt(APP_NAME), brandTextX, y + 4.4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  setText(MUTED);
  doc.text(txt("Manajemen Kasbon & Piutang"), brandTextX, y + 8.6);

  // Judul dokumen (kanan)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  setText(NEUTRAL);
  doc.text(txt("Daftar Piutang"), RIGHT_X, y + 4.6, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  setText(MUTED);
  doc.text(txt(`Dicetak ${cetakLabel}`), RIGHT_X, y + 8.6, { align: "right" });

  y += logoH + 4;

  // Garis pemisah tipis
  hairline(MARGIN_X, y, RIGHT_X, y);
  y += 5;

  // Keterangan filter (teks polos, tanpa kotak)
  if (keterangan) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    setText(MUTED);
    const lines = doc.splitTextToSize(txt(`Filter: ${keterangan}`), contentWidth) as string[];
    doc.text(lines[0] ?? "", MARGIN_X, y);
    y += 6;
  }

  /* --------------------------- Ringkasan (3 kolom) ----------------------- */
  const pelangganBerhutang = items.filter((p) => p.totalSisa > 0).length;

  const ringkasan: Array<{ label: string; value: string; color: Rgb }> = [
    {
      label: "Total Piutang",
      value: formatRupiah(totalSisa),
      color: totalSisa > 0 ? DANGER : NEUTRAL,
    },
    { label: "Pelanggan Berhutang", value: formatAngka(pelangganBerhutang), color: NEUTRAL },
    { label: "Pelanggan Ditampilkan", value: formatAngka(items.length), color: NEUTRAL },
  ];

  const colW = contentWidth / ringkasan.length;
  ringkasan.forEach((k, i) => {
    const x = MARGIN_X + i * colW + (i === 0 ? 0 : 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    setText(MUTED);
    doc.text(txt(k.label), x, y + 2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    setText(k.color);
    doc.text(txt(k.value), x, y + 9);

    // Pemisah vertikal antar kolom
    if (i > 0) hairline(MARGIN_X + i * colW, y - 1, MARGIN_X + i * colW, y + 11);
  });
  y += 11 + 7;

  /* -------------------------------- Tabel ------------------------------- */
  const body = items.map((p, i) => [
    txt(String(i + 1)),
    txt(p.nama || "-"),
    txt(p.telepon || "-"),
    txt(formatRupiah(p.limitPiutang)),
    txt(formatRupiah(p.totalPiutang)),
    txt(formatRupiah(p.totalSisa)),
    txt(formatAngka(p.jumlahBonAktif)),
    txt(statusPelanggan(p)),
  ]);

  const totalLimit = items.reduce((a, p) => a + p.limitPiutang, 0);
  const totalKasbon = items.reduce((a, p) => a + p.totalPiutang, 0);
  const totalSisaTampil = items.reduce((a, p) => a + p.totalSisa, 0);

  autoTable(doc, {
    ...tableStyleBase,
    theme: "plain",
    startY: y,
    margin: { top: 18, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 16 },
    styles: {
      ...tableStyleBase.styles,
      fontSize: 8,
      cellPadding: { top: 2.4, bottom: 2.4, left: 1.5, right: 1.5 },
      valign: "middle",
      textColor: NEUTRAL,
      fillColor: false,
      lineWidth: 0,
    },
    headStyles: {
      fillColor: false,
      textColor: MUTED,
      fontStyle: "bold",
      fontSize: 7.5,
    },
    footStyles: {
      fillColor: false,
      textColor: NEUTRAL,
      fontStyle: "bold",
    },
    showHead: "everyPage",
    showFoot: "lastPage",
    body: body.length > 0 ? body : [[txt("Tidak ada data."), "", "", "", "", "", "", ""]],
    head: [
      [
        txt("No"),
        txt("Nama Pelanggan"),
        txt("No. HP"),
        txt("Limit"),
        txt("Total Kasbon"),
        txt("Sisa Tagihan"),
        txt("Bon"),
        txt("Status"),
      ],
    ],
    foot: [
      [
        {
          content: txt("Total"),
          colSpan: 3,
          styles: { halign: "right" as const },
        },
        { content: txt(formatRupiah(totalLimit)), styles: { halign: "right" as const } },
        { content: txt(formatRupiah(totalKasbon)), styles: { halign: "right" as const } },
        { content: txt(formatRupiah(totalSisaTampil)), styles: { halign: "right" as const } },
        "",
        "",
      ],
    ],
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 44 },
      2: { cellWidth: 24 },
      3: { cellWidth: 22, halign: "right" },
      4: { cellWidth: 23, halign: "right" },
      5: { cellWidth: 24, halign: "right" },
      6: { cellWidth: 11, halign: "center" },
      7: { cellWidth: 25, halign: "center" },
    },
    didParseCell: (data) => {
      // Header mengikuti perataan kolomnya.
      if (data.section === "head") {
        data.cell.styles.halign = KOLOM_ALIGN[data.column.index] ?? "left";
        return;
      }
      if (data.section !== "body") return;
      const row = items[data.row.index];
      if (!row) return;

      // Sisa tagihan merah bila masih ada hutang.
      if (data.column.index === 5 && row.totalSisa > 0) {
        data.cell.styles.textColor = DANGER;
        data.cell.styles.fontStyle = "bold";
      }
      // Limit merah bila piutang pelanggan melebihi limit.
      if (
        data.column.index === 3 &&
        row.limitPiutang > 0 &&
        row.totalSisa > row.limitPiutang
      ) {
        data.cell.styles.textColor = DANGER;
      }
      // Nomor urut & nomor HP lebih redup.
      if (data.column.index === 0 || data.column.index === 2) {
        data.cell.styles.textColor = MUTED;
      }
      // Warna status (teks saja).
      if (data.column.index === 7) {
        const s = statusPelanggan(row);
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor =
          s === "Lunas" ? SUCCESS : s === "Cicilan" ? WARNING : DANGER;
      }
    },
    didDrawCell: (data) => {
      const { x, y: cy, width, height } = data.cell;
      if (data.section === "head") {
        // Garis tegas di bawah header.
        hairline(x, cy + height, x + width, cy + height, 0.4, NEUTRAL);
      } else if (data.section === "body") {
        // Garis tipis antar baris.
        hairline(x, cy + height, x + width, cy + height, 0.15);
      } else if (data.section === "foot") {
        // Garis tegas di atas total.
        hairline(x, cy, x + width, cy, 0.4, NEUTRAL);
      }
    },
    didDrawPage: (data) => {
      // Header ringkas di halaman lanjutan.
      if (data.pageNumber > 1) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        setText(NEUTRAL);
        doc.text(txt(APP_NAME), MARGIN_X, 11);
        doc.setFont("helvetica", "normal");
        setText(MUTED);
        doc.text(txt("Daftar Piutang"), RIGHT_X, 11, { align: "right" });
        hairline(MARGIN_X, 13, RIGHT_X, 13);
      }
    },
  });

  /* ------------------------------- Footer ------------------------------- */
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const fy = PAGE_HEIGHT - 9;
    hairline(MARGIN_X, fy - 3.5, RIGHT_X, fy - 3.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setText(MUTED);
    doc.text(txt(APP_NAME), MARGIN_X, fy);
    doc.text(txt(`Halaman ${i} / ${totalPages}`), RIGHT_X, fy, { align: "right" });
  }

  doc.save(`daftar-piutang-${fileDate}.pdf`);
}