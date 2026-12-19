import { z } from "zod";

export const createKasbonSchema = z.object({
  pelangganId: z.string().min(1, "Pelanggan wajib dipilih"),
  catatan: z.string().trim().optional(),
  diambilOleh: z.string().trim().max(100).optional(),
  items: z
    .array(
      z.object({
        produkId: z.string().optional(),
        namaItem: z.string().min(1, "Nama item wajib diisi"),
        qty: z.number().int().positive(),
        satuan: z.string().trim().max(50).optional(),
        satuanJualId: z.string().min(1).optional(),
        harga: z.number().int().nonnegative(),
      })
    )
    .min(1, "Minimal 1 item kasbon"),
  jatuhTempo: z.string().optional(),
  /** Waktu kasbon dicatat (ISO UTC); dipakai sebagai createdAt agar masuk hari WIB yang dipilih. */
  tanggal: z.string().datetime({ offset: true }).optional(),
});

export const buktiPembayaranSchema = z.object({
  filename: z.string().min(1),
  contentType: z.string().min(1),
  base64: z.string().min(1),
});

export const payPiutangSchema = z.object({
  mode: z.enum(["PER_ITEM", "PER_NOTA", "SEMUA"]),
  piutangId: z.string().optional(),
  itemIds: z.array(z.string()).optional(),
  jumlah: z.number().int().positive().optional(),
  uangDiterima: z.number().int().nonnegative().optional(),
  metode: z.enum(["TUNAI", "QRIS", "TRANSFER"]).default("TUNAI"),
  nomorReferensi: z.string().max(100).optional(),
  buktiUrl: z.string().optional(),
  /** Bukti pembayaran baru (gambar base64) — disimpan ke Object Storage. */
  bukti: buktiPembayaranSchema.optional(),
  catatan: z.string().max(255).optional(),
  // Dibuat sekali saat form dibuka. Opsional dulu supaya frontend lama tidak rusak.
  idempotencyKey: z.string().min(8).max(100).optional(),
});

export type CreateKasbonInput = z.infer<typeof createKasbonSchema>;
export type PayPiutangInput = z.infer<typeof payPiutangSchema>;
export type BuktiPembayaranInput = z.infer<typeof buktiPembayaranSchema>;