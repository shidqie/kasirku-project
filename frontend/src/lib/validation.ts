import { z } from "zod";

/* -------------------------------------------------------------------------- */
/* Batas masukan                                                              */
/* -------------------------------------------------------------------------- */

/** Batas nominal rupiah agar aman di integer JavaScript dan tampilan. */
export const RUPIAH_MAX = 999_999_999_999;
export const QTY_MAX = 1_000_000;
export const NAMA_MAX = 100;
export const CATATAN_MAX = 500;

/* -------------------------------------------------------------------------- */
/* Helper teks                                                                */
/* -------------------------------------------------------------------------- */

/** Rapikan spasi ganda dan trim. Dipakai sebelum validasi teks. */
export function rapikanTeks(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/* -------------------------------------------------------------------------- */
/* Rupiah                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Ambil digit dari masukan apa pun, termasuk paste "Rp 12.500,00".
 * Mengembalikan integer tanpa nol di depan.
 */
export function parseRupiah(value: string): number {
  const integerPart = value.replace(/,\d{1,2}\s*$/, "");
  const digits = integerPart.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return 0;
  const angka = Number(digits);
  if (!Number.isFinite(angka)) return 0;
  return Math.min(Math.trunc(angka), RUPIAH_MAX);
}

/** Skema nominal rupiah non-negatif (boleh 0). */
export const rupiahSchema = z
  .number({ error: "Nominal harus berupa angka" })
  .int("Nominal harus bilangan bulat")
  .nonnegative("Nominal tidak boleh negatif")
  .max(RUPIAH_MAX, `Nominal maksimal ${RUPIAH_MAX}`);

/** Skema nominal rupiah wajib lebih dari 0. */
export const rupiahWajibSchema = rupiahSchema.positive("Nominal harus lebih dari 0");

/* -------------------------------------------------------------------------- */
/* Qty                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Qty lebih dari 0. Bila `desimal` false, hanya bilangan bulat.
 * Desimal dibatasi maksimal 3 digit di belakang koma.
 */
export function qtySchema(desimal = false) {
  return z
    .number({ error: "Qty harus berupa angka" })
    .positive("Qty harus lebih dari 0")
    .max(QTY_MAX, `Qty maksimal ${QTY_MAX}`)
    .refine(
      (value) => desimal || Number.isInteger(value),
      "Qty harus bilangan bulat untuk satuan ini"
    )
    .refine(
      (value) => {
        if (!desimal) return true;
        const pecahan = Math.round((value - Math.trunc(value)) * 1000) / 1000;
        return Math.abs(value - (Math.trunc(value) + pecahan)) < 1e-9;
      },
      "Qty maksimal 3 angka desimal"
    );
}

/* -------------------------------------------------------------------------- */
/* Telepon                                                                    */
/* -------------------------------------------------------------------------- */

/** Normalisasi nomor Indonesia ke bentuk `+62xxxxxxxxx`. */
export function normalisasiTelepon(value: string): string {
  const bersih = value.replace(/[\s\-().]/g, "");
  if (!bersih) return "";
  if (bersih.startsWith("+62")) return `+62${bersih.slice(3).replace(/^0+/, "")}`;
  if (bersih.startsWith("62")) return `+62${bersih.slice(2).replace(/^0+/, "")}`;
  if (bersih.startsWith("0")) return `+62${bersih.slice(1)}`;
  if (bersih.startsWith("8")) return `+62${bersih}`;
  return bersih;
}

/** Format telepon Indonesia yang dipakai UI dan backend. */
export const TELEPON_REGEX = /^\+628\d{8,11}$/;

/** Maksimal digit nasional yang diterima kolom telepon (tanpa prefix 0/62). */
export const TELEPON_MAX_DIGITS = 12;

/**
 * Ambil digit nasional dari input apa pun. Prefix +62/62/0 dibuang karena
 * "+62" sudah ditampilkan tetap di depan kolom.
 * "0812-3456-7890" -> "81234567890"
 */
export function toTeleponDigits(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.startsWith("62")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, TELEPON_MAX_DIGITS);
}

/** "81234567890" -> "0812 3456 7890" untuk tampilan lokal. */
export function formatTeleponInput(digits: string): string {
  const d = digits.replace(/\D/g, "");
  if (!d) return "";
  const lokal = `0${d}`;
  return [lokal.slice(0, 4), lokal.slice(4, 8), lokal.slice(8)].filter(Boolean).join(" ");
}

/** Samakan bentuk nomor untuk pencarian/duplikasi: "0812..." dan "+62812..." -> "812...". */
export function normalisasiTeleponKunci(value: string | null | undefined): string {
  return value ? toTeleponDigits(value) : "";
}

/** Skema telepon Indonesia: 9–15 digit setelah normalisasi. */
export const phoneSchema = z
  .string()
  .transform((value) => normalisasiTelepon(value))
  .refine((value) => {
    if (!value) return true;
    return TELEPON_REGEX.test(value);
  }, "Nomor HP Indonesia tidak valid");

/** Telepon wajib diisi. */
export const phoneWajibSchema = phoneSchema.refine(
  (value) => value.replace(/\D/g, "").length >= 9,
  "Nomor telepon wajib diisi"
);

/* -------------------------------------------------------------------------- */
/* Teks                                                                       */
/* -------------------------------------------------------------------------- */

/** Nama wajib, sudah dirapikan, maksimal 100 karakter. */
export const namaSchema = z
  .string()
  .transform(rapikanTeks)
  .refine((value) => value.length > 0, "Nama wajib diisi")
  .refine((value) => value.length <= NAMA_MAX, `Nama maksimal ${NAMA_MAX} karakter`);

/** Nama opsional; string kosong menjadi undefined. */
export const namaOpsionalSchema = z
  .string()
  .transform(rapikanTeks)
  .refine((value) => value.length <= NAMA_MAX, `Nama maksimal ${NAMA_MAX} karakter`)
  .transform((value) => (value.length ? value : undefined));

/** Catatan opsional, maksimal 500 karakter. */
export const catatanSchema = z
  .string()
  .transform(rapikanTeks)
  .refine((value) => value.length <= CATATAN_MAX, `Catatan maksimal ${CATATAN_MAX} karakter`)
  .transform((value) => (value.length ? value : undefined));

/* -------------------------------------------------------------------------- */
/* Tanggal                                                                    */
/* -------------------------------------------------------------------------- */

/** Tanggal tidak boleh melewati waktu sekarang. */
export const tanggalTidakMasaDepanSchema = z.coerce
  .date({ error: "Tanggal tidak valid" })
  .refine((value) => value.getTime() <= Date.now(), "Tanggal tidak boleh di masa depan");
