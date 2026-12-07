import { z } from "zod";

export const addKasbonSchema = z.object({
  pelangganId: z.string().min(1, "Pilih pelanggan"),
  namaItem: z.string().min(1, "Nama item wajib diisi"),
  qty: z.coerce.number().int().positive("Minimal 1"),
  harga: z.coerce.number().int().nonnegative("Harga tidak valid"),
  catatan: z.string().optional(),
});

export type AddKasbonFormValues = z.infer<typeof addKasbonSchema>;
