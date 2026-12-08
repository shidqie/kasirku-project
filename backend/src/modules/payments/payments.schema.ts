import { z } from "zod";

export const createQrisPaymentSchema = z.object({
  transactionId: z.string().min(1, "ID transaksi wajib diisi"),
});

export const uploadProofSchema = z.object({
  filename: z.string().min(1, "Nama file wajib diisi"),
  contentType: z.string().min(1, "Tipe file wajib diisi"),
  base64: z.string().min(1, "File bukti wajib diunggah"),
});

export const rejectPaymentSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Alasan penolakan minimal 3 karakter")
    .max(300),
});

export const historyQuerySchema = z.object({
  status: z
    .enum([
      "ALL",
      "PENDING",
      "WAITING_VERIFICATION",
      "SUCCESS",
      "REJECTED",
      "EXPIRED",
      "CANCELLED",
    ])
    .default("ALL"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
