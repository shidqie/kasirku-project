import type { jsPDF } from "jspdf";
import {
  MARGIN_TOP,
  MARGIN_X,
  MUTED,
  NEUTRAL,
  PAGE_HEIGHT,
  RIGHT_X,
  txt,
  type Rgb,
} from "./pdfShared";

export interface Logo {
  data: string;
  format: "PNG";
  w: number;
  h: number;
}

/** Perkecil logo sebelum dimasukkan ke PDF agar ukuran berkas tetap ringan. */
export async function muatLogo(url: string): Promise<Logo | null> {
  let objectUrl: string | undefined;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    objectUrl = URL.createObjectURL(await res.blob());
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Logo tidak bisa dibaca"));
      img.src = objectUrl!;
    });
    if (!img.naturalWidth || !img.naturalHeight) return null;
    const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL("image/png"), format: "PNG", w: canvas.width, h: canvas.height };
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const GARIS_TIPIS: Rgb = [222, 226, 230];
const GARIS_TEGAS: Rgb = [190, 197, 204];

export interface HeaderFooterOpsi {
  doc: jsPDF;
  namaToko: string;
  kontakToko?: string;
  judul: string;
  /** Contoh: "Sabtu, 19 Desember 2026 10.30 WIB" */
  dicetak: string;
  logo?: Logo | null;
}

export function buatHeaderFooter(o: HeaderFooterOpsi) {
  const { doc, namaToko, kontakToko, judul, dicetak, logo } = o;
  const halamanBerheader = new Set<number>([1]);

  const warnaTeks = (c: Rgb) => doc.setTextColor(c[0], c[1], c[2]);
  const garis = (y: number, tebal: number, c: Rgb) => {
    doc.setDrawColor(c[0], c[1], c[2]);
    doc.setLineWidth(tebal);
    doc.line(MARGIN_X, y, RIGHT_X, y);
  };

  /** Header penuh di halaman 1. Mengembalikan posisi Y untuk konten berikutnya. */
  const cetakHeaderUtama = (): number => {
    const y0 = MARGIN_TOP;
    const kotakLogo = 14;
    const adaLogo = !!logo && logo.w > 0 && logo.h > 0;
    const kiriX = MARGIN_X + (adaLogo ? kotakLogo + 4 : 0);
    const lebarKiri = RIGHT_X - 72 - kiriX; // sisakan ruang untuk judul di kanan

    if (adaLogo && logo) {
      const skala = Math.min(kotakLogo / logo.w, kotakLogo / logo.h);
      const w = logo.w * skala;
      const h = logo.h * skala;
      doc.addImage(
        logo.data, logo.format,
        MARGIN_X + (kotakLogo - w) / 2, y0 + (kotakLogo - h) / 2,
        w, h, undefined, "FAST",
      );
    }

    // Kiri: nama toko + kontak
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    warnaTeks(NEUTRAL);
    const namaLines = doc.splitTextToSize(txt(namaToko.toUpperCase()), lebarKiri) as string[];
    namaLines.forEach((l, i) => doc.text(l, kiriX, y0 + 5 + i * 6));
    let kiriBawah = y0 + 5 + (namaLines.length - 1) * 6;

    if (kontakToko?.trim()) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      warnaTeks(MUTED);
      const kontakLines = doc.splitTextToSize(txt(kontakToko.trim()), lebarKiri) as string[];
      kontakLines.forEach((l, i) => doc.text(l, kiriX, kiriBawah + 5 + i * 4));
      kiriBawah += 5 + (kontakLines.length - 1) * 4 + 4;
    }

    // Kanan: judul laporan + waktu cetak
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    warnaTeks(NEUTRAL);
    doc.text(txt(judul.toUpperCase()), RIGHT_X, y0 + 5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    warnaTeks(MUTED);
    doc.text(txt(`Dicetak ${dicetak}`), RIGHT_X, y0 + 10, { align: "right" });

    const bawah = Math.max(kiriBawah + 2, y0 + (adaLogo ? kotakLogo : 0), y0 + 11);
    const yGaris = bawah + 4;
    garis(yGaris, 0.6, NEUTRAL);
    garis(yGaris + 1.2, 0.2, GARIS_TEGAS);
    return yGaris + 9;
  };

  /** Header ringkas untuk halaman 2 dst. Aman dipanggil berulang kali. */
  const headerLanjutan = (halaman = doc.getCurrentPageInfo().pageNumber) => {
    if (halaman <= 1 || halamanBerheader.has(halaman)) return;
    halamanBerheader.add(halaman);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    warnaTeks(NEUTRAL);
    doc.text(txt(namaToko), MARGIN_X, 9.5);
    doc.setFont("helvetica", "normal");
    warnaTeks(MUTED);
    doc.text(txt(judul), RIGHT_X, 9.5, { align: "right" });
    if (kontakToko?.trim()) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      warnaTeks(MUTED);
      const alamatSingkat = doc.splitTextToSize(
        txt(kontakToko.trim()),
        RIGHT_X - MARGIN_X
      )[0] as string;
      doc.text(alamatSingkat, MARGIN_X, 13);
      garis(14.8, 0.4, NEUTRAL);
    } else {
      garis(12, 0.4, NEUTRAL);
    }
  };

  /** Panggil sekali di akhir, setelah semua konten selesai. */
  const cetakFooter = () => {
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i += 1) {
      doc.setPage(i);
      const fy = PAGE_HEIGHT - 16;
      garis(fy, 0.25, GARIS_TIPIS);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      warnaTeks(NEUTRAL);
      const nama = txt(namaToko);
      doc.text(nama, MARGIN_X, fy + 4.5);
      const lebarNama = doc.getTextWidth(nama);

      doc.setFont("helvetica", "normal");
      warnaTeks(MUTED);
      doc.text(txt(`  |  ${judul}`), MARGIN_X + lebarNama, fy + 4.5);
      doc.text(txt(`Halaman ${i} dari ${total}`), RIGHT_X, fy + 4.5, { align: "right" });

      doc.setFontSize(6.8);
      warnaTeks(MUTED);
      doc.text(
        txt("Harap simpan dokumen ini sebagai bukti pencatatan resmi. Bila ada ketidaksesuaian, silakan hubungi toko."),
        MARGIN_X,
        fy + 8.5,
      );
    }
  };

  return { cetakHeaderUtama, headerLanjutan, cetakFooter };
}