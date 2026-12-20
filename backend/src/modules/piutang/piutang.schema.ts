import { z } from "zod";

export const createKasbonSchema = z
  .object({
    pelangganId: z.string().min(1, "Pelanggan wajib dipilih"),
    catatan: z.string().trim().optional(),
    diambilOleh: z.string().trim().max(100).optional(),
    namaPengambil: z.string().trim().max(100).optional(),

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
    tanggal: z.string().datetime({ offset: true }).optional(),
  })
  .transform(({ namaPengambil, diambilOleh, ...data }) => ({
    ...data,
    diambilOleh: diambilOleh || namaPengambil || undefined,
  }));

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
  bukti: buktiPembayaranSchema.optional(),
  catatan: z.string().max(255).optional(),
  idempotencyKey: z.string().min(8).max(100).optional(),
});

export type CreateKasbonInput = z.infer<typeof createKasbonSchema>;
export type PayPiutangInput = z.infer<typeof payPiutangSchema>;
export type BuktiPembayaranInput = z.infer<typeof buktiPembayaranSchema>;

export const editKasbonSchema = z.object({
  tanggal: z.string().datetime({ offset: true }),
  diambilOleh: z.string().trim().max(100).optional(),
  catatan: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    id: z.string().optional(),
    namaItem: z.string().trim().min(1).max(200),
    qty: z.number().int().positive().max(1_000_000),
    satuan: z.string().trim().min(1).max(50),
    harga: z.number().int().nonnegative().max(2_147_483_647),
  })).min(1).max(500),
});
export type EditKasbonInput = z.infer<typeof editKasbonSchema>;
