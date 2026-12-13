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
        harga: z.number().int().nonnegative(),
      })
    )
    .min(1, "Minimal 1 item kasbon"),
  jatuhTempo: z.string().optional(),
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
  catatan: z.string().max(255).optional(),
  // Dibuat sekali saat form dibuka. Opsional dulu supaya frontend lama tidak rusak.
  idempotencyKey: z.string().min(8).max(100).optional(),
});

export type CreateKasbonInput = z.infer<typeof createKasbonSchema>;
export type PayPiutangInput = z.infer<typeof payPiutangSchema>;