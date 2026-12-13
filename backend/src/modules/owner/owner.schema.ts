import { z } from "zod";

export const ownerLoginSchema = z.object({
  pin: z
    .string()
    .regex(/^\d{4,8}$/, "PIN harus 4-8 digit angka"),
  slug: z.string().min(24, "Link owner tidak valid"),
});

export const ownerItemParamSchema = z.object({
  itemId: z.string().min(1, "Item tidak valid"),
});

export const ownerHargaSchema = z.object({
  harga: z
    .number({ invalid_type_error: "Harga harus berupa angka" })
    .int("Harga harus bilangan bulat Rupiah")
    .nonnegative("Harga tidak boleh negatif"),
});

export type OwnerLoginInput = z.infer<typeof ownerLoginSchema>;
export type OwnerHargaInput = z.infer<typeof ownerHargaSchema>;
