import { z } from "zod";

const tanggal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD");

export const laporanQuerySchema = z.object({
  preset: z
    .enum(["hari_ini", "kemarin", "7_hari", "bulan_ini", "tahun_ini", "manual", "semua"])
    .optional(),
  dari: tanggal.optional(),
  sampai: tanggal.optional(),
  kasirId: z.string().trim().min(1).optional(),
  produkId: z.string().trim().min(1).optional(),
  kategori: z.string().trim().min(1).optional(),
  metode: z.enum(["ALL", "TUNAI", "QRIS", "KASBON", "TRANSFER"]).default("ALL"),
  status: z
    .enum(["ALL", "BERHASIL", "PENDING", "DIBATALKAN", "REFUND"])
    .default("ALL"),
  statusPiutang: z
    .enum(["ALL", "BELUM_LUNAS", "SEBAGIAN", "LUNAS"])
    .default("ALL"),
  sortProduk: z.enum(["qty", "omzet"]).default("qty"),
});

export type LaporanQuery = z.infer<typeof laporanQuerySchema>;

export const laporanJenisSchema = z.enum([
  "penjualan",
  "keuangan",
  "persediaan",
  "piutang",
]);

export const exportLaporanQuerySchema = laporanQuerySchema.extend({
  jenis: laporanJenisSchema,
  format: z.enum(["csv", "pdf"]).default("csv"),
});

export type LaporanJenis = z.infer<typeof laporanJenisSchema>;
