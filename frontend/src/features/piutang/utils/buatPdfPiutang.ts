import type { CellHookData, RowInput } from "jspdf-autotable";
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

const GARIS: Rgb = [228, 231, 235];
const PUTIH: Rgb = [255, 255, 255];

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
  /** Di aplikasi berisi KasbonView lengkap; dipakai untuk rincian barang. */
  daftarKasbon: Array<{ kode: string } & Partial<KasbonView>>;
}

export interface BuatPdfPiutangInput {
  pelanggan: { nama: string; telepon?: string | null; limitPiutang: number };
  totalSisa: number;
  hariList: PdfHariKasbon[];
  pembayaran: Pembayaran[];
  kasbon?: KasbonView[];
  muatKasbon?: () => Promise<KasbonView[]>;
  action?: AksiPdf;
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
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(" · ");
  const logo = (profil.logo ? await muatLogo(profil.logo) : null) ?? (await muatLogo("/logo.png"));

  // Hanya hari yang masih punya sisa, terbaru di atas.
  const hariList = input.hariList
    .filter((h) => h.view.sisa > 0)
    .sort((a, b) => waktu(b.view.tanggal) - waktu(a.view.tanggal));

  const kodeHari = (h: PdfHariKasbon) =>
    (h.daftarKasbon.length ? h.daftarKasbon.map((b) => b.kode) : [h.view.kode]).map((k) =>
      k.trim(),
    );

  const kodeAktif = new Set(hariList.flatMap(kodeHari));
  const pembayaran = input.pembayaran.filter(
    (p) => typeof p.kodeBon === "string" && kodeAktif.has(p.kodeBon.trim()),
  );

  const kasbonDariHari = hariList
    .flatMap((h) => h.daftarKasbon)
    .filter((b): b is KasbonView => Array.isArray(b.pengambilan) && typeof b.sisa === "number");
  const sumber = input.kasbon ?? (input.muatKasbon ? await input.muatKasbon() : kasbonDariHari);
  const rincian = sumber.filter((b) => b.sisa > 0);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const now = new Date().toISOString();
  const nama = (pelanggan.nama || "-").trim();

  const { cetakHeaderUtama, headerLanjutan, cetakFooter } = buatHeaderFooter({
    doc,
    namaToko,
    kontakToko,
    judul: `Detail Utang ${nama.length > 18 ? `${nama.slice(0, 15).trimEnd()}...` : nama}`,
    dicetak: `${hari(now)}, ${tgl(now)} ${jam(now)} WIB`,
    logo,
  });

  let y = cetakHeaderUtama();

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

  /* ── Header pelanggan minimalis (tanpa kotak) ── */
  tulis(nama, MARGIN_X, y + 3, 12, NEUTRAL, true);
  tulis(pelanggan.telepon || "-", MARGIN_X, y + 8.2, 8.5, MUTED);

  tulis("TOTAL UTANG", RIGHT_X, y + 1.5, 6.8, MUTED, true, "right");
  tulis(formatRupiah(totalSisa), RIGHT_X, y + 8.2, 14, DANGER, true, "right");

  y += 12.5;
  doc.setDrawColor(...GARIS);
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X, y, RIGHT_X, y);
  y += 6;

  /* ── Tabel utama: Tanggal > Pengambilan (tanpa kode BON) > Barang > Subtotal di bawah ── */
  const body: RowInput[] = [];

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

    // Header tanggal saja (subtotal dipindah ke bawah)
    body.push([
      {
        content: txt(`${hari(h.view.tanggal)}, ${tgl(h.view.tanggal)}`),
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

    const kode = new Set(kodeHari(h));
    const kasbonHari = rincian
      .filter((b) => kode.has(b.kode.trim()))
      .sort((a, b) => waktu(a.tanggal) - waktu(b.tanggal));

    if (!kasbonHari.length) {
      body.push([barisInfo("Rincian barang belum tersedia.")]);
    }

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

        // Daftar barang sejajar rata kiri dengan teks "Jam ..."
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

    // Subtotal / Jumlah per hari di bagian BAWAH setelah semua produk
    body.push([
      {
        content: txt(`Subtotal`),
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
        content: txt(formatRupiah(h.view.sisa)),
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

  const dasar = {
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
    didDrawPage: () => headerLanjutan(),
  };

  const akhirTabel = () =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;

  autoTable(doc, {
    ...dasar,
    startY: y,
    head: [["BARANG", "QTY", "HARGA", "JUMLAH"]],
    body,
    foot: [
      [
        { content: "TOTAL", colSpan: 3 },
        {
          content: txt(formatRupiah(hariList.reduce((s, h) => s + h.view.sisa, 0))),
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

  y = akhirTabel() + 10;

  /* ── Riwayat Pembayaran ── */
  if (pembayaran.length) {
    if (y > PAGE_HEIGHT - 45) {
      doc.addPage();
      headerLanjutan();
      y = 24;
    }

    tulis("Riwayat Pembayaran", MARGIN_X, y, 9.5, NEUTRAL, true);
    autoTable(doc, {
      ...dasar,
      startY: y + 3.5,
      styles: {
        ...dasar.styles,
        fontSize: 8.5,
        cellPadding: { top: 2, bottom: 2, left: 0, right: 0.5 },
        lineWidth: { bottom: 0.15 },
        lineColor: GARIS,
      },
      head: [["TANGGAL", "NO. KASBON", "METODE", "NOMINAL"]],
      body: pembayaran.map((p) => [
        txt(`${tgl(p.tanggal ?? null)} · ${jam(p.tanggal ?? null)}`),
        txt(String(p.kodeBon ?? "-")),
        txt(String(p.metode ?? "-")),
        txt(formatRupiah(Number(p.jumlah))),
      ]),
      columnStyles: {
        0: { cellWidth: 44 },
        1: { cellWidth: 38 },
        3: { halign: "right", fontStyle: "bold" },
      },
      didParseCell: (data: CellHookData) => {
        if (data.section === "head" && data.column.index === 3) {
          data.cell.styles.halign = "right";
        }
      },
    });
    y = akhirTabel() + 8;
  }

  cetakFooter();

  const slug =
    nama
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pelanggan";
  const fileName = `List Utang ${slug} ${tanggalFileWib()}.pdf`;
  return jalankanAksiPdf(doc, fileName, input.action ?? "download");
}