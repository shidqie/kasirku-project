import { z } from "zod";

const tanggal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD");

export const listTransaksiQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z
    .enum(["ALL", "BERHASIL", "PENDING", "DIBATALKAN", "REFUND"])
    .default("ALL"),
  metode: z.enum(["ALL", "TUNAI", "QRIS", "KASBON", "TRANSFER"]).default("ALL"),
  kasirId: z.string().trim().optional(),
  dari: tanggal.optional(),
  sampai: tanggal.optional(),
  perluVerifikasi: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === "true")),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(["createdAt", "total"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export type ListTransaksiQuery = z.infer<typeof listTransaksiQuerySchema>;

export const idParamSchema = z.object({
  id: z.string().min(1, "ID wajib diisi"),
});

export const aksiTransaksiSchema = z.object({
  alasan: z
    .string()
    .trim()
    .min(3, "Alasan minimal 3 karakter")
    .max(300, "Alasan maksimal 300 karakter"),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const exportQuerySchema = z.object({
  format: z.enum(["csv", "pdf"]).default("csv"),
});
