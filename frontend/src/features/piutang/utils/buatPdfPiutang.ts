import type { CellHookData } from "jspdf-autotable";
import { formatAngka, formatRupiah } from "@/lib/format";
import { hari, jam, tgl } from "../components/KasbonDetailDrawer";
import type { Pembayaran } from "../components/KasbonDetailDrawer";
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
} from "./pdfShared";

const APP_NAME = "Nama Aplikasi";

type Rgb = [number, number, number];
const GRAY: Rgb = [245, 245, 245];
const WHITE: Rgb = [255, 255, 255];
const SUCCESS: Rgb = [21, 128, 61];
const WARNING: Rgb = [180, 83, 9];

type Align = "left" | "center" | "right";
const ALIGN_KASBON: Align[] = ["center", "left", "left", "right", "right", "right", "right", "center"];
const ALIGN_BAYAR: Align[] = ["center", "left", "left", "left", "left", "right"];

/** Bentuk minimal data hari bon. Cocok dengan tipe HariBon di PiutangDetailPage. */
export interface PdfHariBon {
  id: string;
  view: {
    kode: string;
    tanggal: string | null;
    total: number;
    sisa: number;
    dibayar: number;
    itemCount: number;
  };
  bons: { kode: string }[];
}

export interface BuatPdfPiutangInput {
  pelanggan: { nama: string; telepon?: string | null; limitPiutang: number };
  totalSisa: number;
  hariList: PdfHariBon[];
  pembayaran: Pembayaran[];
}

function statusBon(v: PdfHariBon["view"]): string {
  if (v.sisa <= 0) return "Lunas";
  return v.dibayar > 0 ? "Cicilan" : "Belum Lunas";
}

function kasirBayar(p: unknown): string {
  const x = p as Record<string, unknown>;
  const v = x.diterimaOleh ?? x.kasir ?? x.namaKasir;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return String(o.nama ?? o.name ?? "-");
  }
  return v ? String(v) : "-";
}

const waktu = (iso: string | null | undefined) => new Date(iso ?? 0).getTime() || 0;

export async function buatPdfPiutang(input: BuatPdfPiutangInput): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const { pelanggan, totalSisa, pembayaran } = input;

  // Terbaru di atas
  const hariList = [...input.hariList].sort(
    (a, b) => waktu(b.view.tanggal) - waktu(a.view.tanggal),
  );

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const width = RIGHT_X - MARGIN_X;
  const now = new Date().toISOString();
  const fileDate = tanggalFileWib();
  const printedAt = `${hari(now)}, ${tgl(now)} ${jam(now)} WIB`;
  let y = MARGIN_TOP;

  const setText = (c: Rgb) => doc.setTextColor(c[0], c[1], c[2]);
  const setLine = (c: Rgb) => doc.setDrawColor(c[0], c[1], c[2]);
  const setFill = (c: Rgb) => doc.setFillColor(c[0], c[1], c[2]);

  /* -------------------------------- Header ------------------------------- */
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  setText(NEUTRAL);
  doc.text(txt("Detail Piutang Pelanggan"), MARGIN_X, y + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  setText(MUTED);
  doc.text(txt(APP_NAME), RIGHT_X, y + 5, { align: "right" });
  doc.text(txt(`Dicetak ${printedAt}`), MARGIN_X, y + 10);

  y += 14;
  setLine(LINE_LIGHT);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, y, RIGHT_X, y);
  y += 7;

  /* ------------------------------- Pelanggan ----------------------------- */
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  setText(NEUTRAL);
  doc.text(txt(pelanggan.nama || "-"), MARGIN_X, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setText(MUTED);
  doc.text(txt(pelanggan.telepon || "-"), MARGIN_X, y);
  y += 7;

  /* ------------------------------- Ringkasan ----------------------------- */
  const summaries: Array<[string, string, Rgb]> = [
    ["Total Piutang", formatRupiah(totalSisa), totalSisa > 0 ? DANGER : NEUTRAL],
    ["Limit Piutang", formatRupiah(pelanggan.limitPiutang), NEUTRAL],
    ["Jumlah Kasbon", formatAngka(hariList.length), NEUTRAL],
  ];
  const gap = 4;
  const cardWidth = (width - gap * 2) / 3;
  const cardHeight = 16;

  summaries.forEach(([label, value, color], index) => {
    const x = MARGIN_X + index * (cardWidth + gap);
    setFill(GRAY);
    doc.roundedRect(x, y, cardWidth, cardHeight, 1.5, 1.5, "F");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setText(MUTED);
    doc.text(txt(label), x + 3.5, y + 5.8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    setText(color);
    doc.text(txt(value), x + 3.5, y + 12.2);
  });
  y += cardHeight + 9;

  /* ------------------------- Opsi tabel bersama -------------------------- */
  const headAlign = (aligns: Align[]) => (data: CellHookData) => {
    if (data.section === "head") {
      data.cell.styles.halign = aligns[data.column.index] ?? "left";
    }
  };

  const common = {
    ...tableStyleBase,
    theme: "plain" as const,
    margin: { top: 18, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 16 },
    styles: {
      ...tableStyleBase.styles,
      fontSize: 7.5,
      cellPadding: { top: 2.3, bottom: 2.3, left: 1.5, right: 1.5 },
      valign: "middle" as const,
      textColor: NEUTRAL,
      lineWidth: 0,
    },
    headStyles: { fillColor: GRAY, textColor: NEUTRAL, fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: WHITE },
    footStyles: { fillColor: GRAY, textColor: NEUTRAL, fontStyle: "bold" as const },
    showHead: "everyPage" as const,
    showFoot: "lastPage" as const,
    didDrawCell: (data: CellHookData) => {
      // Garis tipis antar baris data.
      if (data.section !== "body") return;
      const { x, y: cy, width: w, height: h } = data.cell;
      setLine(LINE_LIGHT);
      doc.setLineWidth(0.12);
      doc.line(x, cy + h, x + w, cy + h);
    },
    didDrawPage: (data: { pageNumber: number }) => {
      // Header ringkas di halaman lanjutan.
      if (data.pageNumber > 1) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        setText(NEUTRAL);
        doc.text(txt(`Detail Piutang - ${pelanggan.nama}`), MARGIN_X, 11);
        doc.setFont("helvetica", "normal");
        setText(MUTED);
        doc.text(txt(APP_NAME), RIGHT_X, 11, { align: "right" });
        setLine(LINE_LIGHT);
        doc.setLineWidth(0.2);
        doc.line(MARGIN_X, 13, RIGHT_X, 13);
      }
    },
  };

  const judulBagian = (judul: string) => {
    if (y > PAGE_HEIGHT - 45) {
      doc.addPage();
      y = 22;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setText(NEUTRAL);
    doc.text(txt(judul), MARGIN_X, y);
    y += 3;
  };

  const akhirTabel = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;

  /* ---------------------------- Tabel Daftar Kasbon ---------------------- */
  judulBagian("Daftar Kasbon");

  const kasbonRows = hariList.map((h, i) => [
    String(i + 1),
    txt(h.bons.map((b) => b.kode).join(", ") || h.view.kode),
    txt(`${hari(h.view.tanggal)}, ${tgl(h.view.tanggal)}`),
    txt(formatAngka(h.view.itemCount)),
    txt(formatRupiah(h.view.total)),
    txt(formatRupiah(h.view.dibayar)),
    txt(formatRupiah(h.view.sisa)),
    txt(statusBon(h.view)),
  ]);

  const sumTotal = hariList.reduce((s, h) => s + h.view.total, 0);
  const sumDibayar = hariList.reduce((s, h) => s + h.view.dibayar, 0);
  const sumSisa = hariList.reduce((s, h) => s + h.view.sisa, 0);

  autoTable(doc, {
    ...common,
    startY: y,
    head: [["No", "No. Kasbon", "Hari/Tanggal", "Barang", "Total", "Dibayar", "Sisa", "Status"].map(txt)],
    body: kasbonRows.length ? kasbonRows : [[txt("Belum ada kasbon."), "", "", "", "", "", "", ""]],
    foot: [
      [
        { content: txt("Total"), colSpan: 4, styles: { halign: "right" as const } },
        { content: txt(formatRupiah(sumTotal)), styles: { halign: "right" as const } },
        { content: txt(formatRupiah(sumDibayar)), styles: { halign: "right" as const } },
        { content: txt(formatRupiah(sumSisa)), styles: { halign: "right" as const } },
        "",
      ],
    ],
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 30 },
      2: { cellWidth: 36 },
      3: { cellWidth: 14, halign: "center" },
      4: { cellWidth: 24, halign: "right" },
      5: { cellWidth: 24, halign: "right" },
      6: { cellWidth: 24, halign: "right" },
      7: { cellWidth: 22, halign: "center" },
    },
    didParseCell: (data) => {
      if (data.section === "head") return headAlign(ALIGN_KASBON)(data);
      if (data.section !== "body") return;
      const row = hariList[data.row.index];
      if (!row) return;

      if (data.column.index === 0) data.cell.styles.textColor = MUTED;
      if (data.column.index === 6 && row.view.sisa > 0) {
        data.cell.styles.textColor = DANGER;
        data.cell.styles.fontStyle = "bold";
      }
      if (data.column.index === 7) {
        const s = statusBon(row.view);
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor =
          s === "Lunas" ? SUCCESS : s === "Cicilan" ? WARNING : DANGER;
      }
    },
  });

  y = akhirTabel() + 10;

  /* ------------------------ Tabel Riwayat Pembayaran --------------------- */
  judulBagian("Riwayat Pembayaran");

  const bayarRows = pembayaran.map((p, i) => [
    String(i + 1),
    txt(`${hari(p.tanggal ?? null)}, ${tgl(p.tanggal ?? null)} ${jam(p.tanggal ?? null)} WIB`),
    txt(String(p.kodeBon ?? "-")),
    txt(String(p.metode ?? "-")),
    txt(kasirBayar(p)),
    txt(formatRupiah(Number(p.jumlah))),
  ]);

  const sumBayar = pembayaran.reduce((s, p) => s + Number(p.jumlah), 0);

  autoTable(doc, {
    ...common,
    startY: y,
    head: [["No", "Tanggal", "No. Kasbon", "Metode", "Kasir", "Nominal"].map(txt)],
    body: bayarRows.length ? bayarRows : [[txt("Belum ada pembayaran."), "", "", "", "", ""]],
    foot: [
      [
        { content: txt("Total Dibayar"), colSpan: 5, styles: { halign: "right" as const } },
        { content: txt(formatRupiah(sumBayar)), styles: { halign: "right" as const } },
      ],
    ],
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 46 },
      2: { cellWidth: 32 },
      3: { cellWidth: 26 },
      4: { cellWidth: 36 },
      5: { cellWidth: 34, halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section === "head") return headAlign(ALIGN_BAYAR)(data);
      if (data.section !== "body") return;
      if (data.column.index === 0) data.cell.styles.textColor = MUTED;
      if (data.column.index === 5) data.cell.styles.fontStyle = "bold";
    },
  });

  /* --------------------------------- Footer ------------------------------ */
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const fy = PAGE_HEIGHT - 9;
    setLine(LINE_LIGHT);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, fy - 3.5, RIGHT_X, fy - 3.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    setText(MUTED);
    doc.text(txt(APP_NAME), MARGIN_X, fy);
    doc.text(txt(`Halaman ${i} / ${totalPages}`), RIGHT_X, fy, { align: "right" });
  }

  const slug =
    (pelanggan.nama || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pelanggan";
  doc.save(`piutang-${slug}-${fileDate}.pdf`);
}