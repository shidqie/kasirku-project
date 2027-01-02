import type { CellHookData, RowInput } from "jspdf-autotable";
import { formatAngka, formatRupiah } from "@/lib/format";
import { alamatToko, getProfilToko } from "@/lib/profileToko";
import { hari, jam, tgl, type KasbonView } from "../components/KasbonDetailDrawer";
import type { PiutangSummaryItem } from "../types";
import {
  DANGER,
  LINE_LIGHT,
  MARGIN_X,
  MUTED,
  NEUTRAL,
  RIGHT_X,
  jalankanAksiPdf,
  tableStyleBase,
  tanggalFileWib,
  txt,
  type AksiPdf,
  type Rgb,
} from "./pdfShared";
import { buatHeaderFooter, muatLogo } from "./buatPdfHeader";

/* ------------------------------ Konfigurasi ------------------------------ */

/** Dipakai hanya bila nama toko di Profil Toko masih kosong. */
const NAMA_TOKO_FALLBACK = "Toko";
/** Dipakai bila belum ada logo yang diunggah di Profil Toko. */
const LOGO_URL = "/logo.png";

export interface TokoInfo {
  nama: string;
  alamat?: string;
  telepon?: string;
}

export interface BuatPdfDaftarPiutangInput {
  items: PiutangSummaryItem[];
  /** Ambil transaksi pelanggan dari sumber yang sama dengan drawer detail kasbon. */
  muatKasbon: (pelanggan: PiutangSummaryItem) => Promise<KasbonView[]>;
  /** Total sisa seluruh piutang (mengikuti data, bukan hasil filter). */
  totalSisa: number;
  /** Keterangan filter/pencarian yang sedang aktif, dicetak di bawah header. */
  keterangan?: string;
  /** Opsional. Default: diambil otomatis dari halaman Profil Toko. */
  toko?: TokoInfo;
  action?: AksiPdf;
  namaFile?: string;
}

/* -------------------------------- Helper -------------------------------- */

/** Status ringkas per pelanggan, sama istilahnya dengan detail kasbon. */
function statusPelanggan(p: PiutangSummaryItem): string {
  if (p.totalSisa <= 0) return "Lunas";
  return p.totalPiutang - p.totalSisa > 0 ? "Cicilan" : "Belum Lunas";
}

const waktu = (iso: string | null | undefined) => new Date(iso ?? 0).getTime() || 0;

// Warna garis lembut agar angka tetap mudah dibaca.
const GARIS: Rgb = [228, 231, 235];
const GARIS_TABEL: Rgb = [222, 226, 230];
const GARIS_BAGIAN: Rgb = [190, 197, 204];
const PUTIH: Rgb = [255, 255, 255];

type Align = "left" | "center" | "right";
const KOLOM_ALIGN: Align[] = ["left", "left", "right", "right", "center", "left"];

/**
 * PDF daftar piutang (gaya minimalis): hitam-putih, tanpa kotak/isian warna,
 * hanya garis tipis dan satu aksen merah untuk sisa tagihan.
 */
export async function buatPdfDaftarPiutang(
  input: BuatPdfDaftarPiutangInput,
): Promise<{ fileName: string; blob: Blob; blobUrl?: string }> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const { keterangan, muatKasbon } = input;
  const items = input.items.filter((p) => p.totalSisa > 0);
  const totalSisa = items.reduce((jumlah, p) => jumlah + p.totalSisa, 0);

  const rincian = await Promise.all(
    items.map(async (pelanggan) => ({
      pelanggan,
      daftarKasbon: (await muatKasbon(pelanggan)).filter((b) => b.sisa > 0),
    })),
  );

  const profil = getProfilToko();
  const toko: TokoInfo = input.toko ?? {
    nama: profil.namaToko,
    alamat: alamatToko(profil),
    telepon: profil.telepon,
  };
  const namaToko = toko.nama?.trim() || NAMA_TOKO_FALLBACK;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = RIGHT_X - MARGIN_X;
  const nowIso = new Date().toISOString();
  const fileDate = tanggalFileWib();
  const cetakLabel = `${hari(nowIso)}, ${tgl(nowIso)} ${jam(nowIso)} WIB`;

  const logo = (profil.logo ? await muatLogo(profil.logo) : null) ?? (await muatLogo(LOGO_URL));

  const setText = (c: Rgb) => doc.setTextColor(c[0], c[1], c[2]);
  const setDraw = (c: Rgb) => doc.setDrawColor(c[0], c[1], c[2]);
  const hairline = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    w = 0.2,
    c: Rgb = LINE_LIGHT,
  ) => {
    setDraw(c);
    doc.setLineWidth(w);
    doc.line(x1, y1, x2, y2);
  };

  const tulis = (
    teks: string,
    x: number,
    yy: number,
    ukuran = 9,
    warna: Rgb = NEUTRAL,
    tebal = false,
    align: "left" | "right" = "left",
  ) => {
    doc.setFont("helvetica", tebal ? "bold" : "normal");
    doc.setFontSize(ukuran);
    doc.setTextColor(warna[0], warna[1], warna[2]);
    doc.text(txt(teks), x, yy, { align });
  };

  const judulLaporan = "Rekap Piutang Pelanggan";
  const kontakToko = [toko.alamat?.trim(), toko.telepon?.trim()].filter(Boolean).join(" · ");

  const { cetakHeaderUtama, headerLanjutan, cetakFooter } = buatHeaderFooter({
    doc,
    namaToko,
    kontakToko,
    judul: judulLaporan,
    dicetak: cetakLabel,
    logo,
  });

  const tengahX = (MARGIN_X + RIGHT_X) / 2;

  let y = cetakHeaderUtama();
  if (keterangan?.trim()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setText(MUTED);
    const lines = doc.splitTextToSize(txt(keterangan.trim()), contentWidth) as string[];
    doc.text(lines, tengahX, y, { align: "center" });
    y += lines.length * 4 + 4;
  }

  /* ------------------------ Ringkasan (teks, 3 kolom) -------------------- */
  const pelangganBerhutang = items.filter((p) => p.totalSisa > 0).length;

  const ringkasan: Array<{ label: string; value: string; color: Rgb }> = [
    {
      label: "TOTAL PIUTANG",
      value: formatRupiah(totalSisa),
      color: totalSisa > 0 ? DANGER : NEUTRAL,
    },
    { label: "PELANGGAN BERHUTANG", value: formatAngka(pelangganBerhutang), color: NEUTRAL },
    { label: "PELANGGAN DITAMPILKAN", value: formatAngka(items.length), color: NEUTRAL },
  ];

  const colW = contentWidth / ringkasan.length;
  const atasRingkasan = y;
  ringkasan.forEach((k, i) => {
    const x = MARGIN_X + i * colW + colW / 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    setText(MUTED);
    doc.text(txt(k.label), x, y, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    setText(k.color);
    doc.text(txt(k.value), x, y + 7.5, { align: "center" });

    if (i > 0) {
      const gx = MARGIN_X + i * colW;
      hairline(gx, atasRingkasan - 3.5, gx, atasRingkasan + 10, 0.2, LINE_LIGHT);
    }
  });
  y += 7.5 + 10;

  /* -------------------------------- Tabel Rekap ------------------------------- */
  const bodyRekap = items.map((p) => [
    txt(p.nama || "-"),
    txt(p.telepon || "-"),
    txt(formatRupiah(p.totalPiutang)),
    txt(formatRupiah(p.totalSisa)),
    txt(formatAngka(p.jumlahBonAktif)),
    txt(statusPelanggan(p)),
  ]);

  const totalKasbon = items.reduce((a, p) => a + p.totalPiutang, 0);
  const totalSisaTampil = items.reduce((a, p) => a + p.totalSisa, 0);

  autoTable(doc, {
    ...tableStyleBase,
    theme: "plain",
    startY: y,
    margin: { top: 18, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 22 },
    styles: {
      ...tableStyleBase.styles,
      fontSize: 9,
      cellPadding: { top: 3, bottom: 3, left: 1.5, right: 1.5 },
      valign: "middle",
      textColor: NEUTRAL,
      fillColor: false,
      lineWidth: 0,
    },
    headStyles: {
      fillColor: false,
      textColor: MUTED,
      fontStyle: "bold",
      fontSize: 8,
    },
    footStyles: {
      fillColor: false,
      textColor: NEUTRAL,
      fontStyle: "bold",
    },
    showHead: "everyPage",
    showFoot: "lastPage",
    body:
      bodyRekap.length > 0
        ? bodyRekap
        : [[{ content: txt("Tidak ada data."), colSpan: 6, styles: { halign: "center" as const } }]],
    head: [
      [
        txt("PELANGGAN"),
        txt("NO. HP"),
        txt("TOTAL KASBON"),
        txt("SISA TAGIHAN"),
        txt("KASBON"),
        txt("STATUS"),
      ],
    ],
    foot: [
      [
        {
          content: txt("Total"),
          colSpan: 2,
          styles: { halign: "right" as const },
        },
        { content: txt(formatRupiah(totalKasbon)), styles: { halign: "right" as const } },
        { content: txt(formatRupiah(totalSisaTampil)), styles: { halign: "right" as const } },
        "",
        "",
      ],
    ],
    columnStyles: {
      0: { cellWidth: 48 },
      1: { cellWidth: 34 },
      2: { cellWidth: 30, halign: "right" },
      3: { cellWidth: 28, halign: "right" },
      4: { cellWidth: 13, halign: "center" },
      5: { cellWidth: 29, halign: "left" },
    },
    didParseCell: (data) => {
      if (data.section === "head") {
        data.cell.styles.halign = KOLOM_ALIGN[data.column.index] ?? "left";
        return;
      }
      if (data.section !== "body") return;
      const row = items[data.row.index];
      if (!row) return;

      if (data.column.index === 3 && row.totalSisa > 0) {
        data.cell.styles.textColor = DANGER;
      }
      if ([1, 5].includes(data.column.index)) {
        data.cell.styles.textColor = MUTED;
      }
    },
    didDrawCell: (data) => {
      if (data.column.index !== 5) return;
      const bawah = data.cell.y + data.cell.height;
      if (data.section === "head") {
        hairline(MARGIN_X, bawah, RIGHT_X, bawah, 0.22, GARIS_BAGIAN);
      } else if (data.section === "body") {
        hairline(MARGIN_X, bawah, RIGHT_X, bawah, 0.12, GARIS_TABEL);
      }
    },
    didDrawPage: () => headerLanjutan(doc.getCurrentPageInfo().pageNumber),
  });

  /* ------------------- Rincian per pelanggan (gaya minimalis) ------------------- */
  const barisInfo = (content: string, extra: Record<string, unknown> = {}) => ({
    content: txt(content),
    colSpan: 4,
    styles: {
      textColor: MUTED,
      fontSize: 7.6,
      cellPadding: { top: 2.2, bottom: 0.8, left: 0, right: 0 },
      lineWidth: 0,
      ...extra,
    },
  });

  const dasarDetail = {
    ...tableStyleBase,
    theme: "plain" as const,
    margin: { top: 20, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 22 },
    styles: {
      ...tableStyleBase.styles,
      fontSize: 8.8,
      cellPadding: { top: 1.5, bottom: 1.5, left: 0, right: 0 },
      textColor: NEUTRAL,
      fillColor: PUTIH,
      lineWidth: 0,
      valign: "middle" as const,
    },
    headStyles: {
      fillColor: PUTIH,
      textColor: MUTED,
      fontStyle: "bold" as const,
      fontSize: 7.5,
      cellPadding: { top: 1.5, bottom: 2.2, left: 0, right: 0.5 },
      lineWidth: { bottom: 0.35 },
      lineColor: NEUTRAL,
    },
    alternateRowStyles: { fillColor: PUTIH },
    footStyles: {
      fillColor: PUTIH,
      textColor: NEUTRAL,
      fontStyle: "bold" as const,
      fontSize: 10,
      cellPadding: { top: 3.5, bottom: 2, left: 0, right: 0.5 },
      lineWidth: { top: 0.35 },
      lineColor: NEUTRAL,
    },
    showHead: "everyPage" as const,
    showFoot: "lastPage" as const,
    rowPageBreak: "avoid" as const,
    didDrawPage: () => headerLanjutan(doc.getCurrentPageInfo().pageNumber),
  };

  rincian.forEach(({ pelanggan, daftarKasbon }) => {
    doc.addPage();
    headerLanjutan(doc.getNumberOfPages());
    let detailY = 22;

    /* ── Header pelanggan minimalis (tanpa kotak) ── */
    const namaPelanggan = (pelanggan.nama || "-").trim();
    tulis(namaPelanggan, MARGIN_X, detailY + 3, 12, NEUTRAL, true);
    tulis(pelanggan.telepon?.trim() || "-", MARGIN_X, detailY + 8.2, 8.5, MUTED);

    tulis("TOTAL UTANG", RIGHT_X, detailY + 1.5, 6.8, MUTED, true, "right");
    tulis(
      formatRupiah(pelanggan.totalSisa),
      RIGHT_X,
      detailY + 8.2,
      14,
      pelanggan.totalSisa > 0 ? DANGER : NEUTRAL,
      true,
      "right",
    );

    detailY += 12.5;
    hairline(MARGIN_X, detailY, RIGHT_X, detailY, 0.25, GARIS);
    detailY += 6;

    /* ── Kelompokkan kasbon berdasarkan tanggal (terlama di atas) ── */
    const mapHari = new Map<
      string,
      { tanggal: string | null; kasbonList: KasbonView[]; totalSisaHari: number }
    >();

    daftarKasbon.forEach((b) => {
      const key = tgl(b.tanggal) || "-";
      const existing = mapHari.get(key);
      if (existing) {
        existing.kasbonList.push(b);
        existing.totalSisaHari += b.sisa;
      } else {
        mapHari.set(key, {
          tanggal: b.tanggal,
          kasbonList: [b],
          totalSisaHari: b.sisa,
        });
      }
    });

    const hariList = Array.from(mapHari.values()).sort(
      (a, b) => waktu(a.tanggal) - waktu(b.tanggal),
    );

    const body: RowInput[] = [];

    hariList.forEach((h, idxHari) => {
      if (idxHari > 0) {
        body.push([
          {
            content: "",
            colSpan: 4,
            styles: { cellPadding: { top: 3, bottom: 3, left: 0, right: 0 }, lineWidth: 0 },
          },
        ]);
      }

      // Header tanggal saja (subtotal di bawah)
      body.push([
        {
          content: txt(`${hari(h.tanggal)}, ${tgl(h.tanggal)}`),
          colSpan: 4,
          styles: {
            fontStyle: "bold",
            fontSize: 9,
            textColor: NEUTRAL,
            cellPadding: { top: 1.5, bottom: 1.8, left: 0, right: 0 },
            lineWidth: { bottom: 0.25 },
            lineColor: GARIS,
          },
        },
      ]);

      const kasbonHari = [...h.kasbonList].sort((a, b) => waktu(a.tanggal) - waktu(b.tanggal));

      kasbonHari.forEach((b) => {
        if (!b.pengambilan.length) {
          body.push([barisInfo("Rincian barang belum tersedia.")]);
        }

        b.pengambilan.forEach((g) => {
          const jamTampil = String(jam(g.tanggal)).replace(".", ":");
          const diambilOleh = g.diambilOleh?.trim() || "-";
          const kasir = g.kasir?.trim() || "-";

          const meta = `Jam ${jamTampil} | Diambil oleh : ${diambilOleh} | Kasir : ${kasir}`;

          body.push([
            barisInfo(meta, {
              cellPadding: { top: 2.6, bottom: 0.8, left: 0, right: 0 },
            }),
          ]);

          g.items.forEach((item) => {
            body.push([
              {
                content: txt(`- ${item.nama}`),
                styles: {
                  cellPadding: { top: 1.6, bottom: 1.6, left: 0, right: 2 },
                  lineWidth: { bottom: 0.15 },
                  lineColor: GARIS,
                },
              },
              {
                content: txt(`${formatAngka(item.qty)} ${item.satuan}`),
                styles: {
                  halign: "right",
                  cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 },
                  lineWidth: { bottom: 0.15 },
                  lineColor: GARIS,
                },
              },
              {
                content: txt(formatAngka(item.harga)),
                styles: {
                  halign: "right",
                  cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 },
                  lineWidth: { bottom: 0.15 },
                  lineColor: GARIS,
                },
              },
              {
                content: txt(formatAngka(item.subtotal)),
                styles: {
                  halign: "right",
                  cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 0.5 },
                  lineWidth: { bottom: 0.15 },
                  lineColor: GARIS,
                },
              },
            ]);
          });
        });

        if (b.dibayar > 0) {
          body.push([
            barisInfo(`Sudah dibayar ${formatRupiah(b.dibayar)} · Sisa ${formatRupiah(b.sisa)}`, {
              halign: "right",
              cellPadding: { top: 1.4, bottom: 0.8, left: 0, right: 0.5 },
            }),
          ]);
        }
      });

      // Subtotal per hari di bawah setelah semua produk
      body.push([
        {
          content: txt(`Subtotal ${tgl(h.tanggal)}`),
          colSpan: 3,
          styles: {
            fontStyle: "bold",
            fontSize: 8.8,
            textColor: NEUTRAL,
            halign: "right",
            cellPadding: { top: 2.2, bottom: 2, left: 0, right: 2 },
            lineWidth: { top: 0.25 },
            lineColor: GARIS,
          },
        },
        {
          content: txt(formatRupiah(h.totalSisaHari)),
          styles: {
            fontStyle: "bold",
            fontSize: 9,
            textColor: NEUTRAL,
            halign: "right",
            cellPadding: { top: 2.2, bottom: 2, left: 2, right: 0.5 },
            lineWidth: { top: 0.25 },
            lineColor: GARIS,
          },
        },
      ]);
    });

    if (!body.length) {
      body.push([
        barisInfo("Tidak ada utang yang belum lunas.", {
          halign: "center",
          cellPadding: { top: 6, bottom: 6, left: 0, right: 0 },
        }),
      ]);
    }

    autoTable(doc, {
      ...dasarDetail,
      startY: detailY,
      head: [["BARANG", "QTY", "HARGA", "JUMLAH"]],
      body,
      foot: [
        [
          { content: "TOTAL", colSpan: 3 },
          {
            content: txt(formatRupiah(hariList.reduce((s, h) => s + h.totalSisaHari, 0))),
            styles: { halign: "right" as const, textColor: DANGER },
          },
        ],
      ],
      columnStyles: {
        1: { cellWidth: 26, halign: "right" },
        2: { cellWidth: 28, halign: "right" },
        3: { cellWidth: 32, halign: "right" },
      },
      didParseCell: (data: CellHookData) => {
        if (data.section === "head" && data.column.index > 0) {
          data.cell.styles.halign = "right";
        }
      },
    });
  });

  /* Footer */
  cetakFooter();

  const fileName = `${input.namaFile?.trim() || "Daftar Semua Utang"} ${fileDate}.pdf`;
  return jalankanAksiPdf(doc, fileName, input.action ?? "download");
}