import type { CellHookData } from "jspdf-autotable";
import { formatAngka, formatRupiah } from "@/lib/format";
import { alamatToko, getProfilToko } from "@/lib/profileToko";
import { hari, jam, tgl, type KasbonView } from "../components/KasbonDetailDrawer";
import type { Pembayaran } from "../components/KasbonDetailDrawer";
import {
  DANGER,
  MARGIN_X,
  MUTED,
  NEUTRAL,
  PAGE_HEIGHT,
  RIGHT_X,
  jalankanAksiPdf,
  tableStyleBase,
  tanggalFileWib,
  txt,
  type AksiPdf,
} from "./pdfShared";
import { buatHeaderFooter, muatLogo } from "./buatPdfHeader";

type Rgb = [number, number, number];
type Align = "left" | "center" | "right";

const GARIS_TABEL: Rgb = [222, 226, 230];
const GARIS_BAGIAN: Rgb = [190, 197, 204];
const LATAR_HEADER: Rgb = [246, 247, 249];
const SUCCESS: Rgb = [21, 128, 61];
const WARNING: Rgb = [180, 83, 9];

const ALIGN_KASBON: Align[] = ["center", "left", "left", "right", "right", "right", "right", "center"];
const ALIGN_BAYAR: Align[] = ["center", "left", "left", "left", "left", "right"];

export interface PdfHariKasbon {
  id: string;
  view: {
    kode: string;
    tanggal: string | null;
    total: number;
    sisa: number;
    dibayar: number;
    itemCount: number;
  };
  /** Di aplikasi berisi KasbonView lengkap; dipakai untuk rincian transaksi. */
  daftarKasbon: Array<{ kode: string } & Partial<KasbonView>>;
}

export interface BuatPdfPiutangInput {
  pelanggan: { nama: string; telepon?: string | null; limitPiutang: number };
  totalSisa: number;
  hariList: PdfHariKasbon[];
  pembayaran: Pembayaran[];
  /** Rincian transaksi (barang per pengambilan), sama seperti di drawer detail kasbon. */
  kasbon?: KasbonView[];
  /** Alternatif `kasbon`: dipanggil saat PDF dibuat untuk memuat rincian transaksi. */
  muatKasbon?: () => Promise<KasbonView[]>;
  action?: AksiPdf;
}

function statusKasbon(v: PdfHariKasbon["view"]): string {
  if (v.sisa <= 0) return "Lunas";
  return v.dibayar > 0 ? "Cicilan" : "Belum Lunas";
}

function kasirBayar(p: unknown): string {
  if (!p || typeof p !== "object") return "-";
  const x = p as Record<string, unknown>;
  const v = x.diterimaOleh ?? x.kasir ?? x.namaKasir;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return String(o.nama ?? o.name ?? "-");
  }
  return v ? String(v) : "-";
}

const waktu = (iso: string | null | undefined) => new Date(iso ?? 0).getTime() || 0;

export async function buatPdfPiutang(
  input: BuatPdfPiutangInput,
): Promise<{ fileName: string; blob: Blob; blobUrl?: string }> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const { pelanggan, totalSisa } = input;
  const profil = getProfilToko();
  const namaToko = profil.namaToko?.trim() || "Toko";
  const kontakToko = [alamatToko(profil), profil.telepon]
    .map((v) => v?.trim()).filter(Boolean).join(" · ");
  const logo = (profil.logo ? await muatLogo(profil.logo) : null) ?? await muatLogo("/logo.png");
  // Hanya kelompok kasbon yang masih memiliki sisa ditampilkan.
  const hariList = input.hariList.filter((h) => h.view.sisa > 0).sort(
    (a, b) => waktu(b.view.tanggal) - waktu(a.view.tanggal),
  );

  // Riwayat pembayaran dibatasi ke kode kasbon pada kelompok yang masih aktif.
  const kodeAktif = new Set(
    hariList.flatMap((h) => h.daftarKasbon.length ? h.daftarKasbon.map((b) => b.kode) : [h.view.kode])
      .map((kode) => kode.trim()),
  );
  const pembayaran = input.pembayaran.filter(
    (p) => typeof p.kodeBon === "string" && kodeAktif.has(p.kodeBon.trim()),
  );

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const width = RIGHT_X - MARGIN_X;
  const now = new Date().toISOString();
  const fileDate = tanggalFileWib();
  const printedAt = `${hari(now)}, ${tgl(now)} ${jam(now)} WIB`;

  const setText = (c: Rgb) => doc.setTextColor(c[0], c[1], c[2]);
  const garis = (x1: number, yy: number, x2: number, tebal: number, warna: Rgb) => {
    doc.setDrawColor(warna[0], warna[1], warna[2]);
    doc.setLineWidth(tebal);
    doc.line(x1, yy, x2, yy);
  };

  // Nama dipotong agar tidak menabrak nama toko di header sebelah kiri.
  const potong = (s: string, n: number) =>
    s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s;
  const judulLaporan = `Detail Utang ${potong((pelanggan.nama || "").trim(), 18)}`.trim();

  // Header halaman 1, header lanjutan, dan footer dipakai bersama kedua laporan.
  const { cetakHeaderUtama, headerLanjutan, cetakFooter } = buatHeaderFooter({
    doc,
    namaToko,
    kontakToko,
    judul: judulLaporan,
    dicetak: printedAt,
    logo,
  });

  let y = cetakHeaderUtama();

  /* Pelanggan */
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  setText(NEUTRAL);
  const namaLines = doc.splitTextToSize(txt(pelanggan.nama || "-"), width) as string[];
  doc.text(namaLines, MARGIN_X, y);
  y += Math.max(namaLines.length, 1) * 5 + 1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  setText(MUTED);
  doc.text(txt(pelanggan.telepon || "-"), MARGIN_X, y);
  y += 9;

  /* Ringkasan */
  const summaries: Array<[string, string, Rgb]> = [
    ["Total Piutang", formatRupiah(totalSisa), totalSisa > 0 ? DANGER : NEUTRAL],
    ["Jumlah Kasbon", formatAngka(hariList.length), NEUTRAL],
  ];
  const colWidth = width / summaries.length;
  garis(MARGIN_X, y, RIGHT_X, 0.18, GARIS_TABEL);
  summaries.forEach(([label, value, color], index) => {
    const x = MARGIN_X + index * colWidth + 3;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    setText(MUTED);
    doc.text(txt(label), x, y + 5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setText(color);
    doc.text(txt(value), x, y + 11);
  });
  y += 15;
  garis(MARGIN_X, y, RIGHT_X, 0.18, GARIS_TABEL);
  y += 10;

  const headAlign = (aligns: Align[]) => (data: CellHookData) => {
    if (data.section === "head") {
      data.cell.styles.halign = aligns[data.column.index] ?? "left";
    }
  };

  const common = {
    ...tableStyleBase,
    theme: "plain" as const,
    margin: { top: 19, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 22 },
    styles: {
      ...tableStyleBase.styles,
      fontSize: 9,
      cellPadding: { top: 2.5, bottom: 2.5, left: 1.5, right: 1.5 },
      valign: "middle" as const,
      textColor: NEUTRAL,
      lineWidth: 0,
    },
    headStyles: { fillColor: LATAR_HEADER, textColor: NEUTRAL, fontStyle: "bold" as const, fontSize: 8 },
    alternateRowStyles: { fillColor: [255, 255, 255] as Rgb },
    footStyles: { fillColor: LATAR_HEADER, textColor: NEUTRAL, fontStyle: "bold" as const },
    showHead: "everyPage" as const,
    showFoot: "lastPage" as const,
    didDrawCell: (data: CellHookData) => {
      // Garis digambar sekali setelah kolom terakhir agar tidak bertumpuk.
      if (data.column.index !== data.table.columns.length - 1) return;
      const bawah = data.cell.y + data.cell.height;
      if (data.section === "head") {
        garis(MARGIN_X, bawah, RIGHT_X, 0.2, GARIS_BAGIAN);
      } else if (data.section === "body") {
        garis(MARGIN_X, bawah, RIGHT_X, 0.12, GARIS_TABEL);
      }
    },
    didDrawPage: () => headerLanjutan(),
  };

  const judulBagian = (judul: string) => {
    if (y > PAGE_HEIGHT - 45) {
      doc.addPage();
      headerLanjutan();
      y = 24;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setText(NEUTRAL);
    doc.text(txt(judul), MARGIN_X, y);
    y += 4;
  };

  const akhirTabel = () =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;

  /* Daftar kasbon */
  judulBagian("Daftar Kasbon");
  const kasbonRows = hariList.map((h, i) => [
    String(i + 1),
    txt(h.daftarKasbon.map((b) => b.kode).join(", ") || h.view.kode),
    txt(`${hari(h.view.tanggal)}, ${tgl(h.view.tanggal)}`),
    txt(formatAngka(h.view.itemCount)),
    txt(formatRupiah(h.view.total)),
    txt(formatRupiah(h.view.dibayar)),
    txt(formatRupiah(h.view.sisa)),
    txt(statusKasbon(h.view)),
  ]);

  const sumTotal = hariList.reduce((s, h) => s + h.view.total, 0);
  const sumDibayar = hariList.reduce((s, h) => s + h.view.dibayar, 0);
  const sumSisa = hariList.reduce((s, h) => s + h.view.sisa, 0);

  autoTable(doc, {
    ...common,
    startY: y,
    head: [["No", "No. Kasbon", "Hari/Tanggal", "Barang", "Total", "Dibayar", "Sisa", "Status"].map(txt)],
    body: kasbonRows.length ? kasbonRows : [[
      { content: txt("Tidak ada kasbon yang belum lunas."), colSpan: 8,
        styles: { halign: "center" as const, textColor: MUTED } },
    ]],
    foot: [[
      { content: txt("Total"), colSpan: 4, styles: { halign: "right" as const } },
      { content: txt(formatRupiah(sumTotal)), styles: { halign: "right" as const } },
      { content: txt(formatRupiah(sumDibayar)), styles: { halign: "right" as const } },
      { content: txt(formatRupiah(sumSisa)), styles: { halign: "right" as const } },
      "",
    ]],
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 30 },
      2: { cellWidth: 36 },
      3: { cellWidth: 14, halign: "right" },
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
        const s = statusKasbon(row.view);
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = s === "Lunas" ? SUCCESS : s === "Cicilan" ? WARNING : DANGER;
      }
    },
  });

  y = akhirTabel() + 12;

  /* Rincian transaksi */
  // Urutan sumber: `kasbon` -> `muatKasbon` -> daftarKasbon di dalam hariList (bila lengkap).
  const kasbonDariHari = hariList
    .flatMap((h) => h.daftarKasbon)
    .filter((b): b is KasbonView => Array.isArray(b.pengambilan) && typeof b.sisa === "number");
  const kasbonSumber = input.kasbon ?? (input.muatKasbon ? await input.muatKasbon() : kasbonDariHari);
  const kasbonRincian = kasbonSumber.filter((b) => b.sisa > 0);
  const batasBawah = PAGE_HEIGHT - 22;
  const pastikanRuang = (tinggi: number) => {
    if (y + tinggi > batasBawah) {
      doc.addPage();
      headerLanjutan();
      y = 24;
    }
  };

  if (kasbonRincian.length === 0) {
    judulBagian("Rincian Transaksi");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setText(MUTED);
    doc.text("Rincian transaksi belum tersedia.", MARGIN_X, y + 4);
    y += 16;
  } else {
    judulBagian("Rincian Transaksi");
    y += 5;

    kasbonRincian.forEach((b, indeksKasbon) => {
      pastikanRuang(40);

      if (!b.pengambilan.length) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        setText(MUTED);
        doc.text(txt(`${b.kode}  ·  Rincian barang belum tersedia.`), MARGIN_X, y);
        y += 8;
      }

      b.pengambilan.forEach((g) => {
        pastikanRuang(30);

        /* Pengambilan N - kode kasbon, lalu hari/tanggal/jam */
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        setText(NEUTRAL);
        doc.text(txt(`Pengambilan ${g.ke} - ${b.kode}`), MARGIN_X, y);
        y += 5;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        setText(MUTED);
        doc.text(
          txt(`${hari(g.tanggal)}, ${tgl(g.tanggal)} - ${jam(g.tanggal)} WIB`),
          MARGIN_X,
          y,
        );
        y += 6;

        const infoLines = [
          `Yang mengambil: ${g.diambilOleh?.trim() || "—"}`,
          `Kasir: ${g.kasir?.trim() || "-"}`,
        ];
        for (const info of infoLines) {
          const lines = doc.splitTextToSize(txt(info), width) as string[];
          for (const line of lines) {
            pastikanRuang(6);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            setText(MUTED);
            doc.text(line, MARGIN_X, y);
            y += 4.5;
          }
        }
        y += 2;

        if (!g.items.length) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8.5);
          setText(MUTED);
          doc.text("Tidak ada barang.", MARGIN_X, y + 3);
          y += 11;
          return;
        }

        /* Nama Barang | Qty | Harga | Jumlah */
        autoTable(doc, {
          ...common,
          startY: y,
          head: [["Nama Barang", "Qty", "Harga", "Jumlah"].map(txt)],
          body: g.items.map((item) => [
            txt(item.nama),
            txt(`${formatAngka(item.qty)} ${item.satuan}`),
            txt(formatRupiah(item.harga)),
            txt(formatRupiah(item.subtotal)),
          ]),
          // Total lebar 182 mm; sisa diambil kolom nama barang.
          columnStyles: {
            0: { halign: "left" },
            1: { cellWidth: 26, halign: "right" },
            2: { cellWidth: 32, halign: "right" },
            3: { cellWidth: 34, halign: "right" },
          },
          didParseCell: headAlign(["left", "right", "right", "right"]),
        });
        y = akhirTabel() + 7;
      });

      /* Total, Dibayar, Sisa (per kasbon, rata kanan) */
      pastikanRuang(24);
      const labelX = RIGHT_X - 70;
      const barisTotal: Array<{ label: string; nilai: number; warna: Rgb; tebal: boolean }> = [
        { label: "Total", nilai: b.total, warna: NEUTRAL, tebal: false },
        { label: "Dibayar", nilai: b.dibayar, warna: NEUTRAL, tebal: false },
        { label: "Sisa", nilai: b.sisa, warna: b.sisa > 0 ? DANGER : NEUTRAL, tebal: true },
      ];
      garis(labelX, y - 4, RIGHT_X, 0.18, GARIS_TABEL);
      barisTotal.forEach((r) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        setText(MUTED);
        doc.text(txt(r.label), labelX, y);
        doc.setFont("helvetica", r.tebal ? "bold" : "normal");
        doc.setFontSize(r.tebal ? 10 : 9);
        setText(r.warna);
        doc.text(txt(formatRupiah(r.nilai)), RIGHT_X, y, { align: "right" });
        y += 5.5;
      });
      garis(MARGIN_X, y - 1.5, RIGHT_X, 0.2, GARIS_BAGIAN);
      if (indeksKasbon < kasbonRincian.length - 1) y += 8;
    });
    y += 12;
  }

  /* Riwayat pembayaran */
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

  if (bayarRows.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setText(MUTED);
    doc.text("Belum ada pembayaran untuk kasbon aktif.", MARGIN_X, y + 4);
  } else {
    autoTable(doc, {
      ...common,
      startY: y,
      head: [["No", "Tanggal", "No. Kasbon", "Metode", "Kasir", "Nominal"].map(txt)],
      body: bayarRows,
      foot: [[
        { content: txt("Total Dibayar"), colSpan: 5, styles: { halign: "right" as const } },
        { content: txt(formatRupiah(sumBayar)), styles: { halign: "right" as const } },
      ]],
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
  }

  /* Footer */
  cetakFooter();

  const slug = (pelanggan.nama || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "pelanggan";
  const fileName = `List Utang ${slug} ${fileDate}.pdf`;
  return jalankanAksiPdf(doc, fileName, input.action ?? "download");
}