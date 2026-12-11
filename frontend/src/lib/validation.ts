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
  const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return 0;
  const angka = Number(digits);
  if (!Number.isFinite(angka)) return 0;
  return Math.min(Math.trunc(angka), RUPIAH_MAX);
}

/** Skema nominal rupiah non-negatif (boleh 0). */
export const rupiahSchema = z
  .number({ invalid_type_error: "Nominal harus berupa angka" })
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
    .number({ invalid_type_error: "Qty harus berupa angka" })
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
  const bersih = value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  if (bersih.startsWith("+62")) return `+62${bersih.slice(3).replace(/\D/g, "")}`;
  if (bersih.startsWith("62")) return `+62${bersih.slice(2)}`;
  if (bersih.startsWith("0")) return `+62${bersih.slice(1)}`;
  if (bersih.startsWith("+")) return bersih;
  return bersih ? `+62${bersih}` : "";
}

/** Skema telepon Indonesia: 9–15 digit setelah normalisasi. */
export const phoneSchema = z
  .string()
  .transform((value) => normalisasiTelepon(value))
  .refine((value) => {
    if (!value) return true;
    const digit = value.replace(/\D/g, "");
    return digit.length >= 9 && digit.length <= 15;
  }, "Nomor telepon harus 9–15 digit");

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
  .date({ invalid_type_error: "Tanggal tidak valid" })
  .refine((value) => value.getTime() <= Date.now(), "Tanggal tidak boleh di masa depan");
