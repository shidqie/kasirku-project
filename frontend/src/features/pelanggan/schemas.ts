import { z } from "zod";
import {
  TELEPON_REGEX,
  normalisasiTeleponKunci,
  toTeleponDigits,
  formatTeleponInput,
} from "@/lib/validation";

export const NAMA_MAX = 120;
export const ALAMAT_MAX = 255;
export const CATATAN_MAX = 500;
export const LIMIT_MAX_DIGITS = 10;

export {
  toTeleponDigits,
  formatTeleponInput,
  normalisasiTeleponKunci,
};

export const pelangganFormSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(1, "Nama pelanggan wajib diisi")
    .max(NAMA_MAX, `Nama maksimal ${NAMA_MAX} karakter`),
  telepon: z
    .string()
    .min(1, "Nomor HP / WhatsApp wajib diisi")
    .regex(TELEPON_REGEX, "Nomor tidak valid. Contoh: 812 3456 7890"),
  alamat: z.string().trim().max(ALAMAT_MAX, `Alamat maksimal ${ALAMAT_MAX} karakter`),
  limitPiutang: z
    .number({ message: "Limit piutang harus berupa angka" })
    .int("Limit piutang harus bilangan bulat")
    .min(0, "Limit piutang tidak boleh negatif"),
  catatan: z.string().trim().max(CATATAN_MAX, `Catatan maksimal ${CATATAN_MAX} karakter`),
});

export type PelangganFormInput = z.infer<typeof pelangganFormSchema>;
export type PelangganFormField = keyof PelangganFormInput;

// Form ringkas dari halaman Kasir: nomor HP wajib diisi.
export const pelangganCepatSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(1, "Nama pelanggan wajib diisi")
    .max(NAMA_MAX, `Nama maksimal ${NAMA_MAX} karakter`),
  telepon: z
    .string()
    .trim()
    .min(1, "Nomor HP wajib diisi")
    .regex(TELEPON_REGEX, "Nomor tidak valid. Contoh: 812 3456 7890"),
  alamat: z.string().trim().max(ALAMAT_MAX, `Alamat maksimal ${ALAMAT_MAX} karakter`),
  catatan: z.string().trim().max(CATATAN_MAX, `Catatan maksimal ${CATATAN_MAX} karakter`),
});

export type PelangganCepatInput = z.infer<typeof pelangganCepatSchema>;
export type PelangganCepatField = keyof PelangganCepatInput;

/* -------------------------------------------------------------------------- */
/* Anggota                                                                    */
/* -------------------------------------------------------------------------- */

export const NAMA_ANGGOTA_MAX = 100;

export interface AnggotaDraft {
  /** `id` kosong berarti anggota baru. */
  id?: string;
  nama: string;
}

/**
 * Validasi daftar anggota dan kembalikan pesan per indeks.
 * Aturan: semua baris wajib diisi, maksimal 100 karakter, tidak boleh duplikat.
 */
export function cekAnggota(anggota: AnggotaDraft[]): Record<number, string> {
  const errors: Record<number, string> = {};
  const terlihat = new Map<string, number>();

  anggota.forEach((a, i) => {
    const nama = a.nama.trim();
    if (!nama) {
      errors[i] = "Nama anggota wajib diisi";
      return;
    }
    if (nama.length > NAMA_ANGGOTA_MAX) {
      errors[i] = `Nama anggota maksimal ${NAMA_ANGGOTA_MAX} karakter`;
      return;
    }
    const kunci = nama.toLowerCase();
    const sebelumnya = terlihat.get(kunci);
    if (sebelumnya !== undefined) {
      errors[i] = "Nama anggota tidak boleh sama";
      if (!errors[sebelumnya]) errors[sebelumnya] = "Nama anggota tidak boleh sama";
    } else {
      terlihat.set(kunci, i);
    }
  });

  return errors;
}