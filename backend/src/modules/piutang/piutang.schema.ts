import { z } from "zod";

export const createKasbonSchema = z.object({
  pelangganId: z.string().min(1, "Pelanggan wajib dipilih"),
  catatan: z.string().max(255).optional(),
  jatuhTempo: z.string().datetime().optional(),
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
});

export const payPiutangSchema = z.object({
  mode: z.enum(["PER_ITEM", "PER_NOTA", "SEMUA"]),
  piutangId: z.string().optional(),
  itemIds: z.array(z.string()).optional(),
  jumlah: z.number().int().positive().optional(),
  metode: z.enum(["TUNAI", "QRIS"]).default("TUNAI"),
  catatan: z.string().max(255).optional(),
});

export type CreateKasbonInput = z.infer<typeof createKasbonSchema>;
export type PayPiutangInput = z.infer<typeof payPiutangSchema>;
