/* -------------------------------------------------------------------------- */
/* Barcode Detection                                                          */
/* -------------------------------------------------------------------------- */

/* ---------- BarcodeDetector (browser API) ---------- */
/**
 * Cek apakah Browser mengukung BarcodeDetector.
 * @returns true jika supported, false jika tidak.
 */
export function isBarcodeDetectorSupported(): boolean {
  if (typeof window === "undefined") return false;
  return typeof (window as any).BarcodeDetector !== "undefined";
}

/* ---------- Normalisasi barcode ---------- */
/**
 * Normalisasi kode batang: trim, uppercase, remove spasi.
 * Barcode yang valid biasanya terdiri dari digit dan huruf uppercase.
 */
export function normalisasiBarcode(value: string): string {
  return value.trim().replace(/\s+/g, "").toUpperCase();
}

/**
 * Validasi apakah string merupakan barcode yang valid (hanya karakter alfanumerik).
 * Returns true jika setidaknya 1 karakter alfanumerik ditemukan.
 */
export function isValidBarcode(value: string): boolean {
  const cleaned = normalisasiBarcode(value);
  return cleaned.length > 0 && /^[A-Z0-9]+$/.test(cleaned);
}

/**
 * Ekstrak kode dari teks yang mungkin mengandung barcode.
 * Contoh: "Barcode: 1234567890" -> "1234567890"
 * Atau: "ID:ABC123" -> "ABC123"
 */
export function ekstrakBarcodeDariTeks(value: string): string | null {
  const cleaned = value.trim().replace(/\s+/g, "");
  // Cari pola: sekumpulan digit/huruf setelah beberapa kata kunci
  const patterns = [
    /(?:^|\D)(\d{6,})$/,        // angka 6+ di akhir
    /(?:^|\D)([A-Z0-9]{6,})$/,  // alfanumerik 6+ di akhir
    /(?:^|\D)(\d{6,})(?:\D|$)/, // angka 6+ diikuti karakter lain atau EOF
    /(?:^|\D)([A-Z0-9]{6,})(?:\D|$)/, // alfanumerik 6+ diikuti karakter lain atau EOF
  ];

  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match && match[1]) {
      return normalisasiBarcode(match[1]);
    }
  }

  // Jika tidak cocok pola di atas, coba ambil semua alfanumerik jika cukup panjang
  const allAlphanum = cleaned.replace(/[^A-Z0-9]/g, "");
  if (allAlphanum.length >= 6) {
    return normalisasiBarcode(allAlphanum);
  }

  return null;
}

/* ---------- Deteksi barcode utama ---------- */
/**
 * Coba deteksi barcode menggunakan BarcodeDetector API (browser).
 * Jika tidak didukung, gunakan fallback ekstrak dari teks.
 * Kembalikan normalized barcode atau null.
 */
export async function deteksiBarcodeBarcodeDetector(
  input: string
): Promise<string | null> {
  // Pertama coba ekstrak dari teks (work offline, tanpa dependensi API)
  const extracted = ekstrakBarcodeDariTeks(input);
  if (extracted) return extracted;

  // Jika BarcodeDetector didukung, coba gunakan
  if (isBarcodeDetectorSupported()) {
    try {
      const detector = new (window as any).BarcodeDetector({});
      const code = await detector.detect(input);
      if (code && code.text) {
        return normalisasiBarcode(code.text);
      }
    } catch (e) {
      // BarcodeDetector gagal, fallthrough ke null
    }
  }

  return null;
}

/* ---------- Deteksi Kotak (Box) ---------- */
/**
 * Coba deteksi kotak (QRCode/barcode) menggunakan BarcodeDetector.
 * BarcodeDetector dapat mendeteksi CODE_128, CODE_39, EAN_13, DAN_9, DAN_10, ITF, MSI, PDF_417, QR_CODE.
 */
export async function deteksiKotakBarcodeDetector(
  input: string
): Promise<string | null> {
  if (!isBarcodeDetectorSupported()) return null;

  try {
    const detector = new (window as any).BarcodeDetector({
      codeTypes: ["CODE_128", "CODE_39", "EAN_13", "EAN_8", "QR_CODE"],
    });
    const result = await detector.detect(input);
    if (result && result.text) {
      return normalisasiBarcode(result.text);
    }
  } catch (e) {
    // Gagal mendeteksi
  }

  return null;
}