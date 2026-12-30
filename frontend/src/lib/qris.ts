/**
 * Utilitas QRIS (standar EMVCo MPM yang dipakai QRIS Indonesia).
 *
 * Alur "statis -> dinamis":
 *   1. Baca payload teks dari gambar QRIS statis toko (decodeQrisFromImage).
 *   2. Ubah Point of Initiation (tag 01) dari "11" (statis) jadi "12" (dinamis),
 *      sisipkan nominal di tag 54, (opsional) timpa nama merchant di tag 59,
 *      lalu hitung ulang CRC16 di tag 63 (buildDynamicQris).
 *   3. Render payload baru sebagai QR.
 *
 * Catatan: tidak ada notifikasi pembayaran otomatis dari QRIS statis,
 * jadi konfirmasi tetap manual (cek mutasi / bukti pembayaran).
 */

export interface TlvItem {
  tag: string;
  value: string;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), hasil 4 hex huruf besar. */
export function crc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Pecah payload menjadi daftar TLV tingkat atas: TTLLVVV... */
export function parseTlv(payload: string): TlvItem[] {
  const items: TlvItem[] = [];
  let i = 0;
  while (i < payload.length) {
    const tag = payload.slice(i, i + 2);
    const lenStr = payload.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      throw new Error("Format QRIS tidak valid");
    }
    const len = Number(lenStr);
    const value = payload.slice(i + 4, i + 4 + len);
    if (value.length !== len) throw new Error("Format QRIS tidak valid");
    items.push({ tag, value });
    i += 4 + len;
  }
  return items;
}

const toTlv = (tag: string, value: string) =>
  `${tag}${String(value.length).padStart(2, "0")}${value}`;

const MERCHANT_NAME_MAX = 25; // batas tag 59 (EMV)

/** Tag 59: ASCII saja, spasi dirapikan, maksimal 25 karakter. */
const sanitizeMerchantName = (name: string) =>
  name.replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim().slice(0, MERCHANT_NAME_MAX);

/** Cek cepat: struktur TLV benar, tag 00 ada, dan CRC cocok. */
export function isValidQrisPayload(payload: string): boolean {
  try {
    const text = payload.trim();
    const items = parseTlv(text);
    const last = items[items.length - 1];
    if (!items.some((i) => i.tag === "00")) return false;
    if (!last || last.tag !== "63" || last.value.length !== 4) return false;
    return crc16(text.slice(0, -4)) === last.value.toUpperCase();
  } catch {
    return false;
  }
}

export function validasiQrisStatisAsli(payload: string): string {
  const text = payload.trim();
  if (!isValidQrisPayload(text)) throw new Error("Kode QRIS atau checksum tidak valid.");
  const items = parseTlv(text);
  if (items.find((item) => item.tag === "01")?.value === "12" || items.some((item) => item.tag === "54")) {
    throw new Error("Gunakan QRIS statis tanpa nominal dari penyedia QRIS toko.");
  }
  if (items.find((item) => item.tag === "53")?.value !== "360" ||
      items.find((item) => item.tag === "58")?.value !== "ID") {
    throw new Error("Gunakan QRIS Indonesia dalam rupiah.");
  }
  return text;
}

/** Ambil nama merchant (tag 59) dari payload QRIS. Kosong jika tidak ada. */
export function getQrisMerchantName(payload: string): string {
  try {
    return parseTlv(payload.trim()).find((i) => i.tag === "59")?.value.trim() ?? "";
  } catch {
    return "";
  }
}

/**
 * Bangun QRIS dinamis dari payload QRIS statis + nominal (rupiah, bilangan bulat).
 * Jika `merchantName` diisi, tag 59 (nama merchant) ditimpa (maks. 25 karakter ASCII).
 * Melempar Error berpesan Bahasa Indonesia jika payload tidak valid.
 */
export function buildDynamicQris(
  staticPayload: string,
  amount: number,
  merchantName?: string
): string {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Nominal tidak valid");
  }

  const payload = staticPayload.trim();
  const items = parseTlv(payload);
  const last = items[items.length - 1];

  if (!items.some((i) => i.tag === "00") || !last || last.tag !== "63" || last.value.length !== 4) {
    throw new Error("Gambar ini bukan kode QRIS yang valid");
  }
  if (crc16(payload.slice(0, -4)) !== last.value.toUpperCase()) {
    throw new Error("Checksum QRIS tidak cocok. Unggah ulang gambar QRIS asli.");
  }

  const name = merchantName ? sanitizeMerchantName(merchantName) : "";

  let hasInitiation = false;
  let hasName = false;
  const next: TlvItem[] = items
    .filter((i) => i.tag !== "63" && i.tag !== "54")
    .map((i) => {
      if (i.tag === "01") {
        hasInitiation = true;
        return { tag: "01", value: "12" };
      }
      if (i.tag === "59") {
        hasName = true;
        if (name) return { tag: "59", value: name };
      }
      return i;
    });
  if (!hasInitiation) next.push({ tag: "01", value: "12" });
  if (name && !hasName) next.push({ tag: "59", value: name });
  next.push({ tag: "54", value: String(amount) });

  // Urutan tag harus naik (00, 01, 26.., 52, 53, 54, 58, 59, ...)
  next.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));

  const body = next.map((i) => toTlv(i.tag, i.value)).join("") + "6304";
  return body + crc16(body);
}

/** Fungsi bersama: ubah QRIS statis toko menjadi QRIS dinamis sesuai nominal. */
export function qrisDenganNominal(
  qrisStatis: string,
  nominal: number,
  merchantName?: string
): string {
  return buildDynamicQris(qrisStatis, nominal, merchantName);
}

/* ---------- Baca QR dari gambar (browser) ---------- */

const decodeCache = new Map<string, string>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gambar QRIS tidak bisa dibuka"));
    img.src = src;
  });
}

/**
 * Baca payload teks dari gambar QRIS statis (URL / data URL / object URL).
 * Mendukung poster merchant (QR kecil di tengah gambar). Hasil di-cache per sumber.
 * Membutuhkan paket `jsqr`.
 */
export async function decodeQrisFromImage(src: string): Promise<string> {
  const cached = decodeCache.get(src);
  if (cached) return cached;

  const [{ default: jsQR }, img] = await Promise.all([import("jsqr"), loadImage(src)]);

  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  if (!w0 || !h0) throw new Error("Gambar QRIS tidak bisa dibuka");

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Browser tidak mendukung pembacaan gambar");

  let foundNonQris = false;

  // Coba ukuran asli, lalu diperbesar (QR di poster sering kecil), lalu diperkecil.
  for (const factor of [1, 2, 0.5]) {
    const k = Math.min(factor, 3000 / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k));
    const h = Math.max(1, Math.round(h0 * k));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = "#fff"; // latar putih untuk PNG transparan
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    let data: ImageData;
    try {
      data = ctx.getImageData(0, 0, w, h);
    } catch {
      throw new Error("Gambar tidak bisa dibaca (diblokir CORS). Unggah ulang gambar QRIS.");
    }

    const code = jsQR(data.data, w, h, { inversionAttempts: "attemptBoth" });
    if (!code?.data) continue;

    const text = code.data.trim();
    if (text.startsWith("000201")) {
      decodeCache.set(src, text);
      return text;
    }
    foundNonQris = true;
  }

  throw new Error(
    foundNonQris
      ? "QR pada gambar bukan kode QRIS"
      : "QR pada gambar tidak terbaca. Unggah gambar yang lebih jelas."
  );
}