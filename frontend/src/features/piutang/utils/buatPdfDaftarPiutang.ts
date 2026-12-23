import { formatAngka, formatRupiah } from "@/lib/format";
import { alamatToko, getProfilToko } from "@/lib/profileToko";
import { hari, jam, tgl, type KasbonView } from "../components/KasbonDetailDrawer";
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

// Warna garis sengaja dibuat lebih lembut agar angka tetap mudah dibaca.
const GARIS_TABEL: Rgb = [222, 226, 230];
const GARIS_BAGIAN: Rgb = [190, 197, 204];

type Align = "left" | "center" | "right";
const KOLOM_ALIGN: Align[] = ["left", "left", "right", "right", "center", "left"];

/**
 * PDF daftar piutang (gaya minimalis): hitam-putih, tanpa kotak/isian warna,
 * hanya garis tipis dan satu aksen merah untuk sisa tagihan.
 */
export async function buatPdfDaftarPiutang(
  input: BuatPdfDaftarPiutangInput,
): Promise<{ fileName: string; blob: Blob; blobUrl?: string }> {
  // Dynamic import: jspdf hanya dimuat saat tombol Unduh PDF diklik.
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const { keterangan, muatKasbon } = input;
  const items = input.items.filter((p) => p.totalSisa > 0);
  const totalSisa = items.reduce((jumlah, p) => jumlah + p.totalSisa, 0);
  // Muat seluruh rincian sebelum menyimpan PDF agar kegagalan API tidak
  // menghasilkan laporan yang tampak lengkap padahal datanya belum tersedia.
  const rincian = await Promise.all(items.map(async (pelanggan) => ({
    pelanggan,
    daftarKasbon: (await muatKasbon(pelanggan)).filter((b) => b.sisa > 0),
  })));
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

  const judulLaporan = "Rekap Piutang Pelanggan";
  const kontakToko = [toko.alamat?.trim(), toko.telepon?.trim()].filter(Boolean).join(" · ");

  // Header halaman 1, header lanjutan, dan footer dipakai bersama kedua laporan.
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
    // Tiap kolom dibagi rata, isinya di tengah kolom.
    const x = MARGIN_X + i * colW + colW / 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    setText(MUTED);
    doc.text(txt(k.label), x, y, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    setText(k.color);
    doc.text(txt(k.value), x, y + 7.5, { align: "center" });

    // Garis tipis pemisah antarkolom.
    if (i > 0) {
      const gx = MARGIN_X + i * colW;
      hairline(gx, atasRingkasan - 3.5, gx, atasRingkasan + 10, 0.2, LINE_LIGHT);
    }
  });
  y += 7.5 + 10;

  /* -------------------------------- Tabel ------------------------------- */
  const body = items.map((p) => [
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
    body: body.length > 0 ? body : [[
      { content: txt("Tidak ada data."), colSpan: 6, styles: { halign: "center" as const } },
    ]],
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
      // Header mengikuti perataan kolomnya.
      if (data.section === "head") {
        data.cell.styles.halign = KOLOM_ALIGN[data.column.index] ?? "left";
        return;
      }
      if (data.section !== "body") return;
      const row = items[data.row.index];
      if (!row) return;

      // Satu-satunya aksen warna: sisa tagihan yang masih berhutang.
      if (data.column.index === 3 && row.totalSisa > 0) {
        data.cell.styles.textColor = DANGER;
      }
      // Nomor HP dan status lebih redup.
      if ([1, 5].includes(data.column.index)) {
        data.cell.styles.textColor = MUTED;
      }
    },
    didDrawCell: (data) => {
      // Satu garis utuh per baris menghindari sambungan antarsel.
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

  /* ------------------------ Rincian per pelanggan ---------------------- */
  const tabelTerakhirY = () => {
    const pdf = doc as typeof doc & { lastAutoTable?: { finalY?: number } };
    return pdf.lastAutoTable?.finalY ?? y;
  };
  const batasBawah = PAGE_HEIGHT - 22;
  let detailY = 0;
  const halamanDetailBaru = () => {
    doc.addPage();
    headerLanjutan(doc.getNumberOfPages());
    detailY = Math.max(MARGIN_TOP + 4, 22);
  };
  const pastikanRuang = (tinggi: number) => {
    if (detailY + tinggi > batasBawah) halamanDetailBaru();
  };

  /** Pasangan "Label : nilai" dengan titik dua sejajar. */
  const pasangan = (
    label: string,
    nilai: string,
    x: number,
    yy: number,
    opsi: { lebar?: number; warna?: Rgb; tebal?: boolean; ukuran?: number } = {},
  ) => {
    const { lebar = 26, warna = NEUTRAL, tebal = false, ukuran = 9 } = opsi;
    doc.setFontSize(ukuran);
    doc.setFont("helvetica", "normal");
    setText(MUTED);
    doc.text(txt(label), x, yy);
    doc.text(":", x + lebar, yy);
    doc.setFont("helvetica", tebal ? "bold" : "normal");
    setText(warna);
    doc.text(txt(nilai), x + lebar + 3, yy);
  };

  // Setiap pelanggan dimulai di halaman baru (1 pelanggan = 1 halaman;
  // bila kasbonnya banyak, otomatis berlanjut ke halaman berikutnya).
  rincian.forEach(({ pelanggan, daftarKasbon }) => {
    halamanDetailBaru();

    /* ---- Kepala pelanggan: nama, No. HP, Total Utang ---- */
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    setText(NEUTRAL);
    const namaLines = doc.splitTextToSize(
      txt(pelanggan.nama || "-"),
      contentWidth,
    ) as string[];
    doc.text(namaLines, MARGIN_X, detailY);
    detailY += namaLines.length * 6 + 1;

    pasangan("No. HP", pelanggan.telepon?.trim() || "-", MARGIN_X, detailY);
    detailY += 5.2;
    pasangan("Total Utang", formatRupiah(pelanggan.totalSisa), MARGIN_X, detailY, {
      warna: pelanggan.totalSisa > 0 ? DANGER : NEUTRAL,
      tebal: true,
    });
    detailY += 4;
    hairline(MARGIN_X, detailY, RIGHT_X, detailY, 0.25, GARIS_BAGIAN);
    detailY += 8;

    if (daftarKasbon.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      setText(MUTED);
      doc.text("Tidak ada kasbon pada data yang diterima.", MARGIN_X, detailY);
      detailY += 9;
    }

    daftarKasbon.forEach((b, indeksKasbon) => {
      pastikanRuang(40);

      if (!b.pengambilan.length) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        setText(MUTED);
        doc.text(txt(`${b.kode}  ·  Rincian barang belum tersedia.`), MARGIN_X, detailY);
        detailY += 8;
      }

      b.pengambilan.forEach((g) => {
        pastikanRuang(30);

        /* ---- Pengambilan N - kode kasbon, lalu hari/tanggal/jam ---- */
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        setText(NEUTRAL);
        doc.text(txt(`Pengambilan ${g.ke} - ${b.kode}`), MARGIN_X, detailY);
        detailY += 5;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        setText(MUTED);
        doc.text(
          txt(`${hari(g.tanggal)}, ${tgl(g.tanggal)} - ${jam(g.tanggal)} WIB`),
          MARGIN_X,
          detailY,
        );
        detailY += 6;

        /* Nama panjang dibungkus agar tidak bertabrakan. */
        const infoLines = [
          `Yang mengambil: ${g.diambilOleh?.trim() || "—"}`,
          `Kasir: ${g.kasir?.trim() || "-"}`,
        ];
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        setText(MUTED);
        for (const info of infoLines) {
          const lines = doc.splitTextToSize(txt(info), contentWidth) as string[];
          for (const line of lines) {
            pastikanRuang(6);
            doc.text(line, MARGIN_X, detailY);
            detailY += 4.5;
          }
        }
        detailY += 1;
        hairline(MARGIN_X, detailY, RIGHT_X, detailY, 0.2, GARIS_BAGIAN);
        detailY += 1;

        if (!g.items.length) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8.5);
          setText(MUTED);
          doc.text("Tidak ada barang.", MARGIN_X, detailY + 5);
          detailY += 11;
          return;
        }

        /* ---- Nama Barang | Qty | Harga | Jumlah ---- */
        autoTable(doc, {
          ...tableStyleBase,
          theme: "plain",
          startY: detailY,
          margin: { top: 18, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 22 },
          styles: {
            ...tableStyleBase.styles,
            fontSize: 9,
            textColor: NEUTRAL,
            fillColor: false,
            lineWidth: 0,
            cellPadding: { top: 2.2, bottom: 2.2, left: 1.5, right: 1.5 },
            valign: "middle",
          },
          headStyles: {
            fontStyle: "normal",
            textColor: MUTED,
            fillColor: false,
            fontSize: 8,
          },
          showHead: "everyPage",
          head: [["NAMA BARANG", "QTY", "HARGA", "JUMLAH"]],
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
          didParseCell: (data) => {
            // Judul kolom mengikuti perataan isinya (angka rata kanan).
            if (data.section === "head") {
              data.cell.styles.halign = data.column.index === 0 ? "left" : "right";
            }
          },
          didDrawCell: (data) => {
            // Gambar setelah kolom terakhir agar garis menyambung rapi.
            if (data.column.index !== 3) return;
            const bawah = data.cell.y + data.cell.height;
            if (data.section === "head") {
              hairline(MARGIN_X, bawah, RIGHT_X, bawah, 0.18, GARIS_BAGIAN);
            } else if (data.section === "body") {
              hairline(MARGIN_X, bawah, RIGHT_X, bawah, 0.12, GARIS_TABEL);
            }
          },
          didDrawPage: () => headerLanjutan(doc.getCurrentPageInfo().pageNumber),
        });
        detailY = tabelTerakhirY() + 7;
      });

      /* ---- Total, Dibayar, Sisa (per kasbon, rata kanan) ---- */
      pastikanRuang(24);
      const labelX = RIGHT_X - 70;
      const barisTotal: Array<{ label: string; nilai: number; warna: Rgb; tebal: boolean }> = [
        { label: "Total", nilai: b.total, warna: NEUTRAL, tebal: false },
        { label: "Dibayar", nilai: b.dibayar, warna: NEUTRAL, tebal: false },
        { label: "Sisa", nilai: b.sisa, warna: b.sisa > 0 ? DANGER : NEUTRAL, tebal: true },
      ];
      hairline(labelX, detailY - 4, RIGHT_X, detailY - 4, 0.18, GARIS_TABEL);
      barisTotal.forEach((r) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        setText(MUTED);
        doc.text(txt(r.label), labelX, detailY);
        doc.setFont("helvetica", r.tebal ? "bold" : "normal");
        doc.setFontSize(r.tebal ? 10 : 9);
        setText(r.warna);
        doc.text(txt(formatRupiah(r.nilai)), RIGHT_X, detailY, { align: "right" });
        detailY += 5.5;
      });

      // Garis penutup blok total, lalu jarak ke kasbon berikutnya.
      hairline(MARGIN_X, detailY - 1.5, RIGHT_X, detailY - 1.5, 0.2, GARIS_BAGIAN);
      if (indeksKasbon < daftarKasbon.length - 1) detailY += 8;
    });
    detailY += 10;
  });

  /* Footer */
  cetakFooter();

  const fileName = `${input.namaFile?.trim() || "Daftar Semua Utang"} ${fileDate}.pdf`;
  return jalankanAksiPdf(doc, fileName, input.action ?? "download");
}