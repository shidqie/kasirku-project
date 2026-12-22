import { z } from "zod";

export const ownerLoginSchema = z.object({
  pin: z.string().min(1, "Password owner wajib diisi"),
  slug: z.string().min(24, "Link owner tidak valid"),
});

export const ownerItemParamSchema = z.object({
  itemId: z.string().min(1, "Item tidak valid"),
});

export const ownerBonParamSchema = z.object({
  bonId: z.string().min(1, "Bon tidak valid"),
});

export const ownerBatalSchema = z.object({
  alasan: z.string().trim().max(255).optional(),
});

export const ownerHargaSchema = z.object({
  harga: z
    .number({ error: "Harga harus berupa angka" })
    .int("Harga harus bilangan bulat Rupiah")
    .nonnegative("Harga tidak boleh negatif"),
});

export type OwnerLoginInput = z.infer<typeof ownerLoginSchema>;
export type OwnerHargaInput = z.infer<typeof ownerHargaSchema>;
