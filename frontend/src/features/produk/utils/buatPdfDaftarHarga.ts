import { formatRupiah } from "@/lib/format";
import { alamatToko, getProfilToko } from "@/lib/profileToko";
import {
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
} from "@/features/piutang/utils/pdfShared";
import { buatHeaderFooter, muatLogo } from "@/features/piutang/utils/buatPdfHeader";
import type { ProdukRow } from "@/features/produk/types/produk-row.types";

const NAMA_TOKO_FALLBACK = "Toko Kasirku";
const LOGO_URL = "/logo.png";

export type JenisProdukFilter = "semua" | "tunggal" | "varian";

export interface OpsiPdfDaftarHarga {
  rows: ProdukRow[];
  judul?: string;
  keterangan?: string;
  includeHargaBeli?: boolean;
  includeBarcode?: boolean;
  includeMerek?: boolean;
  includeKategori?: boolean;
  action?: AksiPdf;
}

function formatRupiahSpasi(n: number): string {
  return formatRupiah(n).replace(/\u00a0/g, " ").replace(/^Rp(?=\d)/, "Rp ");
}

function formatTanggalWib(): string {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date())
  );
}

function formatWaktuCetakWib(): string {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date()) + " WIB"
  );
}

const GARIS_TABEL: Rgb = [222, 226, 230];
const GARIS_BAGIAN: Rgb = [190, 197, 204];

export async function buatPdfDaftarHarga(
  opsi: OpsiPdfDaftarHarga
): Promise<{ fileName: string; blob: Blob; blobUrl?: string }> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const profil = getProfilToko();
  const namaToko = profil.namaToko?.trim() || NAMA_TOKO_FALLBACK;
  const alamat = alamatToko(profil);
  const kontakToko = [alamat, profil.telepon?.trim()].filter(Boolean).join(" · ");

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = RIGHT_X - MARGIN_X;
  const logo =
    (profil.logo ? await muatLogo(profil.logo) : null) ?? (await muatLogo(LOGO_URL));

  const judul = opsi.judul?.trim() || "Daftar Harga Produk";
  const { cetakHeaderUtama, headerLanjutan, cetakFooter } = buatHeaderFooter({
    doc,
    namaToko,
    kontakToko,
    judul,
    dicetak: formatWaktuCetakWib(),
    logo,
  });

  let y = cetakHeaderUtama();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const infoLines = [
    `Tanggal ${formatTanggalWib()}`,
    opsi.keterangan?.trim() || "",
  ].filter(Boolean);
  for (const line of infoLines) {
    const split = doc.splitTextToSize(txt(line), contentWidth) as string[];
    doc.text(split, MARGIN_X, y);
    y += split.length * 4.2 + 1;
  }
  y += 2;

  // Susun kolom dinamis
  const headers: string[] = ["No.", "Produk"];
  if (opsi.includeMerek) headers.push("Merek");
  if (opsi.includeKategori) headers.push("Kategori");
  headers.push("Varian", "Satuan");
  if (opsi.includeBarcode) headers.push("Barcode");
  if (opsi.includeHargaBeli) headers.push("Harga Beli");
  headers.push("Harga Jual");

  const body = opsi.rows.map((p, idx) => {
    const namaTampil = p.nama;
    const varianLabel = p.varianOf ? p.atribut?.trim() || "Varian" : "—";
    const row: string[] = [String(idx + 1), txt(namaTampil)];
    if (opsi.includeMerek) row.push(txt(p.merek || "—"));
    if (opsi.includeKategori) row.push(txt(p.kategori || "—"));
    row.push(txt(varianLabel), txt(p.satuan || "pcs"));
    if (opsi.includeBarcode) row.push(txt(p.barcode || "—"));
    if (opsi.includeHargaBeli) row.push(txt(formatRupiahSpasi(p.hargaBeli ?? 0)));
    row.push(txt(formatRupiahSpasi(p.hargaJual ?? 0)));
    return row;
  });

  const lastCol = headers.length - 1;
  const hargaBeliCol = opsi.includeHargaBeli ? lastCol - 1 : -1;

  autoTable(doc, {
    ...tableStyleBase,
    theme: "plain",
    startY: y,
    margin: { top: 18, left: MARGIN_X, right: pageWidth - RIGHT_X, bottom: 20 },
    styles: {
      ...tableStyleBase.styles,
      fontSize: 8.5,
      cellPadding: { top: 2.5, bottom: 2.5, left: 1.5, right: 1.5 },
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
    showHead: "everyPage",
    head: [headers.map((h) => txt(h.toUpperCase()))],
    body:
      body.length > 0
        ? body
        : [
            [
              {
                content: txt("Tidak ada produk yang sesuai filter."),
                colSpan: headers.length,
                styles: { halign: "center" as const },
              },
            ],
          ],
    didParseCell: (data) => {
      const idx = data.column.index;
      if (idx === 0) {
        data.cell.styles.halign = "center";
        data.cell.styles.cellWidth = 9;
      } else if (idx === lastCol || idx === hargaBeliCol) {
        data.cell.styles.halign = "right";
      }
      if (data.section === "body" && idx === lastCol) {
        data.cell.styles.fontStyle = "bold";
      }
    },
    didDrawCell: (data) => {
      if (data.column.index !== lastCol) return;
      const bawah = data.cell.y + data.cell.height;
      doc.setDrawColor(
        ...(data.section === "head" ? GARIS_BAGIAN : GARIS_TABEL)
      );
      doc.setLineWidth(data.section === "head" ? 0.25 : 0.12);
      doc.line(MARGIN_X, bawah, RIGHT_X, bawah);
    },
    didDrawPage: () => headerLanjutan(doc.getCurrentPageInfo().pageNumber),
  });

  cetakFooter();

  const fileName = opsi.judul?.trim()
    ? `${opsi.judul.trim()} ${tanggalFileWib()}.pdf`
    : `Daftar Harga Produk ${tanggalFileWib()}.pdf`;
  return jalankanAksiPdf(doc, fileName, opsi.action ?? "download");
}
