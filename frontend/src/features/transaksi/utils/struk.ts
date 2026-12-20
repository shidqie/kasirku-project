import { formatRupiah } from "@/lib/format";
import { alamatToko, type ProfilToko } from "@/lib/profileToko";
import type { TransaksiDTO, TransaksiItemDTO } from "../types";

const METODE_LABEL: Record<string, string> = {
  TUNAI: "Tunai",
  QRIS: "QRIS",
  KASBON: "Kasbon",
};

const FONT_FAMILY =
  '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const STRUK_WIDTH = 360;
const PADDING = 22;
const CONTENT_WIDTH = STRUK_WIDTH - PADDING * 2;
const SCALE = 3;
const WARNA_TEKS = "#111111";
const WARNA_MUTED = "#555555";
const WARNA_GARIS = "#c9c9c9";

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );

export function labelMetode(metode: string): string {
  return METODE_LABEL[metode] ?? metode;
}

export function formatWaktuWib(iso: string | Date): string {
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const tanggal = d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const jam = d
    .toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    })
    .replace(":", ".");
  return `${tanggal}, ${jam} WIB`;
}

/** 08xx, 62xx, +62xx -> 628xx; null bila bukan nomor seluler Indonesia yang valid. */
export function normalisasiNomorWhatsApp(input: string): string | null {
  const digit = input.replace(/\D/g, "");
  if (!digit) return null;
  let nomor: string;
  if (digit.startsWith("62")) nomor = digit;
  else if (digit.startsWith("0")) nomor = `62${digit.slice(1)}`;
  else if (digit.startsWith("8")) nomor = `62${digit}`;
  else return null;
  return /^628\d{7,11}$/.test(nomor) ? nomor : null;
}

export function namaFileStruk(kode: string): string {
  const aman = kode.replace(/[^A-Za-z0-9_-]/g, "-");
  return `Struk-${aman}.png`;
}

export function barisItem(item: TransaksiItemDTO): string {
  const qty = item.jumlahJual ?? item.qty;
  const satuan = item.satuan?.trim();
  const harga = item.hargaSatuan ?? item.harga;
  return `${qty}${satuan ? ` ${satuan}` : ""} x ${formatRupiah(harga)}`;
}

export function barisRingkasan(t: TransaksiDTO): { label: string; nilai: string; penting?: boolean }[] {
  const rows: { label: string; nilai: string; penting?: boolean }[] = [
    { label: "Subtotal", nilai: formatRupiah(t.subtotal) },
  ];
  if (t.diskon > 0) {
    rows.push({ label: "Diskon", nilai: `-${formatRupiah(t.diskon)}` });
  }
  rows.push({ label: "Total", nilai: formatRupiah(t.total), penting: true });
  rows.push({ label: "Metode", nilai: labelMetode(t.metodeBayar) });
  if (t.bayar > 0) {
    rows.push({ label: "Uang diterima", nilai: formatRupiah(t.bayar) });
  }
  if (t.metodeBayar === "TUNAI") {
    rows.push({ label: "Kembalian", nilai: formatRupiah(t.kembalian) });
  }
  return rows;
}

export function buildStrukText(t: TransaksiDTO, profil: ProfilToko): string {
  const alamat = alamatToko(profil);
  const telepon = profil.telepon.trim();
  const lines: string[] = [`*${profil.namaToko || "Kasirku"}*`];
  if (alamat) lines.push(alamat);
  if (telepon) lines.push(`Telp: ${telepon}`);

  lines.push("------------------------------");
  lines.push(`No. Transaksi: ${t.kode}`);
  lines.push(`Tanggal: ${formatWaktuWib(t.createdAt)}`);
  lines.push(`Kasir: ${t.user?.nama ?? "-"}`);
  if (t.pelanggan?.nama) lines.push(`Pelanggan: ${t.pelanggan.nama}`);
  lines.push("------------------------------");

  if (t.items.length === 0) {
    lines.push(t.catatan?.trim() || "Pembayaran QRIS cepat");
  } else {
    for (const item of t.items) {
      lines.push(item.namaProduk);
      lines.push(`  ${barisItem(item)} = ${formatRupiah(item.subtotal)}`);
    }
  }

  lines.push("------------------------------");
  for (const row of barisRingkasan(t)) {
    lines.push(row.penting ? `*${row.label}: ${row.nilai}*` : `${row.label}: ${row.nilai}`);
  }
  lines.push("------------------------------");
  lines.push("Terima kasih telah berbelanja.");
  return lines.join("\n");
}

export function tautanWhatsApp(nomor: string, pesan: string): string {
  return `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
}

/* -------------------------------------------------------------------------- */
/* Cetak (HTML 80mm)                                                          */
/* -------------------------------------------------------------------------- */

export function cetakStrukDigital(t: TransaksiDTO, profil: ProfilToko): boolean {
  const win = window.open("", "_blank", "width=420,height=720");
  if (!win) return false;

  const alamat = alamatToko(profil);
  const telepon = profil.telepon.trim();
  const metaRows = [
    `<tr><td>No. Transaksi</td><td class="r">${esc(t.kode)}</td></tr>`,
    `<tr><td>Tanggal</td><td class="r">${esc(formatWaktuWib(t.createdAt))}</td></tr>`,
    `<tr><td>Kasir</td><td class="r">${esc(t.user?.nama ?? "-")}</td></tr>`,
  ];
  if (t.pelanggan?.nama) {
    metaRows.push(
      `<tr><td>Pelanggan</td><td class="r">${esc(t.pelanggan.nama)}</td></tr>`
    );
  }

  const itemsHtml =
    t.items.length === 0
      ? `<tr><td colspan="2">${esc(t.catatan?.trim() || "Pembayaran QRIS cepat")}</td></tr>`
      : t.items
          .map(
            (item) => `<tr>
              <td>${esc(item.namaProduk)}<br/><small>${esc(barisItem(item))}</small></td>
              <td class="r">${formatRupiah(item.subtotal)}</td>
            </tr>`
          )
          .join("");

  const ringkasanHtml = barisRingkasan(t)
    .map(
      (row) =>
        `<tr class="${row.penting ? "b" : ""}"><td>${esc(row.label)}</td><td class="r">${esc(row.nilai)}</td></tr>`
    )
    .join("");

  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Struk ${esc(t.kode)}</title>
  <style>
    *{box-sizing:border-box}
    body{font-family:${FONT_FAMILY};font-size:11px;line-height:1.45;width:80mm;margin:0 auto;padding:10px 12px;color:#111;background:#fff}
    header{text-align:center}
    header img{max-width:56px;max-height:56px;object-fit:contain;margin-bottom:4px}
    h1{font-size:15px;margin:0;line-height:1.25}
    header p{margin:1px 0;font-size:10px;color:#555}
    .sep{border-top:1px dashed #999;margin:8px 0}
    table{width:100%;border-collapse:collapse}
    td{padding:1.5px 0;vertical-align:top}
    .r{text-align:right;white-space:nowrap}
    small{font-size:9.5px;color:#555}
    .b{font-weight:700}
    .total td{font-size:13px;font-weight:700;padding-top:2px}
    footer{text-align:center;font-size:10.5px;font-weight:600;margin-top:2px}
    @media print{body{width:auto;padding:0}}
  </style></head><body>
  <header>
    ${profil.logo ? `<img src="${esc(profil.logo)}" alt="Logo toko" />` : ""}
    <h1>${esc(profil.namaToko || "Kasirku")}</h1>
    ${alamat ? `<p>${esc(alamat)}</p>` : ""}
    ${telepon ? `<p>Telp: ${esc(telepon)}</p>` : ""}
  </header>
  <div class="sep"></div>
  <table>${metaRows.join("")}</table>
  <div class="sep"></div>
  <table>${itemsHtml}</table>
  <div class="sep"></div>
  <table>${ringkasanHtml}</table>
  <div class="sep"></div>
  <footer>Terima kasih telah berbelanja.</footer>
  <script>(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){window.focus();window.print();});window.onafterprint=function(){window.close();};</script>
  </body></html>`;

  win.document.write(html);
  win.document.close();
  return true;
}

/* -------------------------------------------------------------------------- */
/* Ekspor PNG (canvas 3x)                                                     */
/* -------------------------------------------------------------------------- */

type DrawOp =
  | {
      type: "text";
      text: string;
      x: number;
      y: number;
      font: string;
      color: string;
      align: CanvasTextAlign;
    }
  | { type: "line"; y: number; dashed: boolean }
  | { type: "image"; image: HTMLImageElement; x: number; y: number; w: number; h: number };

const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT_FAMILY}`;

function ukuranFont(fontCss: string): number {
  const match = fontCss.match(/(\d+(?:\.\d+)?)px/);
  return match ? Number(match[1]) : 12;
}

function muatGambar(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderStrukCanvas(
  t: TransaksiDTO,
  profil: ProfilToko
): Promise<HTMLCanvasElement> {
  if (typeof document === "undefined") {
    throw new Error("Canvas hanya tersedia di browser.");
  }
  try {
    await document.fonts?.ready;
  } catch {
    // Lanjut dengan font fallback sistem.
  }

  const ukur = document.createElement("canvas").getContext("2d");
  if (!ukur) throw new Error("Browser tidak mendukung canvas.");

  const wrap = (text: string, maxWidth: number, fontCss: string): string[] => {
    ukur.font = fontCss;
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [""];
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ukur.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      if (ukur.measureText(word).width <= maxWidth) {
        current = word;
        continue;
      }
      let potong = "";
      for (const ch of word) {
        if (potong && ukur.measureText(potong + ch).width > maxWidth) {
          lines.push(potong);
          potong = ch;
        } else {
          potong += ch;
        }
      }
      current = potong;
    }
    if (current) lines.push(current);
    return lines;
  };

  const ops: DrawOp[] = [];
  let cursor = PADDING;

  const addText = (
    text: string,
    x: number,
    fontCss: string,
    color: string,
    align: CanvasTextAlign
  ) => {
    ops.push({
      type: "text",
      text,
      x,
      y: cursor + ukuranFont(fontCss),
      font: fontCss,
      color,
      align,
    });
  };

  const addCentered = (
    text: string,
    fontCss: string,
    color: string,
    lineHeight: number
  ) => {
    for (const line of wrap(text, CONTENT_WIDTH, fontCss)) {
      addText(line, STRUK_WIDTH / 2, fontCss, color, "center");
      cursor += lineHeight;
    }
  };

  const addKeyValue = (label: string, value: string) => {
    const labelFont = font(11, 400);
    const valueFont = font(11, 600);
    const valueWidth = CONTENT_WIDTH - 96;
    const lines = wrap(value, valueWidth, valueFont);
    addText(label, PADDING, labelFont, WARNA_MUTED, "left");
    lines.forEach((line, idx) => {
      if (idx > 0) cursor += 15;
      addText(line, STRUK_WIDTH - PADDING, valueFont, WARNA_TEKS, "right");
    });
    cursor += 17;
  };

  const addDivider = (dashed = true) => {
    cursor += 7;
    ops.push({ type: "line", y: cursor, dashed });
    cursor += 11;
  };

  const addSummaryRow = (label: string, value: string, size = 12, weight = 400) => {
    const labelFont = font(size, weight);
    const valueFont = font(size, weight);
    addText(label, PADDING, labelFont, weight >= 700 ? WARNA_TEKS : WARNA_MUTED, "left");
    addText(value, STRUK_WIDTH - PADDING, valueFont, WARNA_TEKS, "right");
    cursor += size + 7;
  };

  const namaToko = profil.namaToko.trim() || "Kasirku";
  const alamat = alamatToko(profil);
  const telepon = profil.telepon.trim();
  const logo = profil.logo ? await muatGambar(profil.logo) : null;

  if (logo) {
    const ukuran = 52;
    const rasio = Math.min(ukuran / logo.width, ukuran / logo.height);
    const w = Math.max(1, Math.round(logo.width * rasio));
    const h = Math.max(1, Math.round(logo.height * rasio));
    ops.push({
      type: "image",
      image: logo,
      x: (STRUK_WIDTH - w) / 2,
      y: cursor,
      w,
      h,
    });
    cursor += ukuran + 8;
  }

  addCentered(namaToko, font(18, 700), WARNA_TEKS, 23);
  if (alamat) addCentered(alamat, font(10.5, 400), WARNA_MUTED, 15);
  if (telepon) addCentered(`Telp: ${telepon}`, font(10.5, 400), WARNA_MUTED, 15);

  addDivider(true);
  addKeyValue("No. Transaksi", t.kode);
  addKeyValue("Tanggal", formatWaktuWib(t.createdAt));
  addKeyValue("Kasir", t.user?.nama ?? "-");
  if (t.pelanggan?.nama) addKeyValue("Pelanggan", t.pelanggan.nama);
  addDivider(true);

  if (t.items.length === 0) {
    addCentered(
      t.catatan?.trim() || "Pembayaran QRIS cepat",
      font(11.5, 500),
      WARNA_TEKS,
      17
    );
  } else {
    const namaFont = font(12, 600);
    const hargaFont = font(11, 400);
    const maxNama = CONTENT_WIDTH - 84;
    for (const item of t.items) {
      const nameLines = wrap(item.namaProduk, maxNama, namaFont);
      nameLines.forEach((line, idx) => {
        addText(line, PADDING, namaFont, WARNA_TEKS, "left");
        if (idx === 0) {
          addText(
            formatRupiah(item.subtotal),
            STRUK_WIDTH - PADDING,
            namaFont,
            WARNA_TEKS,
            "right"
          );
        }
        cursor += 16;
      });
      for (const line of wrap(barisItem(item), maxNama, hargaFont)) {
        addText(line, PADDING, hargaFont, WARNA_MUTED, "left");
        cursor += 14;
      }
      cursor += 5;
    }
  }

  addDivider(true);
  addSummaryRow("Subtotal", formatRupiah(t.subtotal));
  if (t.diskon > 0) addSummaryRow("Diskon", `-${formatRupiah(t.diskon)}`);
  addDivider(false);
  addSummaryRow("Total", formatRupiah(t.total), 15, 700);
  addSummaryRow("Metode", labelMetode(t.metodeBayar));
  if (t.bayar > 0) addSummaryRow("Uang diterima", formatRupiah(t.bayar));
  if (t.metodeBayar === "TUNAI") {
    addSummaryRow("Kembalian", formatRupiah(t.kembalian));
  }
  addDivider(true);
  addCentered("Terima kasih telah berbelanja.", font(11, 600), WARNA_TEKS, 16);

  const tinggiLogis = Math.ceil(cursor + PADDING - 6);
  const canvas = document.createElement("canvas");
  canvas.width = STRUK_WIDTH * SCALE;
  canvas.height = tinggiLogis * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung canvas.");

  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, STRUK_WIDTH, tinggiLogis);
  ctx.textBaseline = "alphabetic";

  for (const op of ops) {
    if (op.type === "text") {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.textAlign = op.align;
      ctx.fillText(op.text, op.x, op.y);
    } else if (op.type === "line") {
      ctx.strokeStyle = WARNA_GARIS;
      ctx.lineWidth = 1;
      ctx.setLineDash(op.dashed ? [4, 4] : []);
      ctx.beginPath();
      ctx.moveTo(PADDING, op.y);
      ctx.lineTo(STRUK_WIDTH - PADDING, op.y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.drawImage(op.image, op.x, op.y, op.w, op.h);
    }
  }

  return canvas;
}

function canvasKeBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Gagal membuat gambar struk."));
    }, "image/png");
  });
}

export async function buatFileStruk(t: TransaksiDTO, profil: ProfilToko): Promise<File> {
  const canvas = await renderStrukCanvas(t, profil);
  const blob = await canvasKeBlob(canvas);
  return new File([blob], namaFileStruk(t.kode), { type: "image/png" });
}

export function unduhFile(file: File): void {
  const url = URL.createObjectURL(file);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function unduhStrukPng(t: TransaksiDTO, profil: ProfilToko): Promise<string> {
  const file = await buatFileStruk(t, profil);
  unduhFile(file);
  return file.name;
}
