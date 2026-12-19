import { z } from "zod";

export const kasbonItemSchema = z.object({
  produkId: z.string().optional(),
  namaItem: z.string().trim().min(1, "Nama barang wajib diisi"),
  qty: z.coerce.number().int("Qty harus bilangan bulat").positive("Qty minimal 1"),
  satuan: z.string().trim().optional(),
  satuanJualId: z.string().optional(),
  harga: z.coerce.number().int("Harga harus bilangan bulat").nonnegative("Harga tidak valid"),
});

export const addKasbonSchema = z.object({
  pelangganId: z.string().min(1, "Pilih pelanggan"),
  namaPengambil: z.string().trim().min(1, "Nama yang mengambil wajib diisi"),
  diambilOleh: z.string().trim().optional(),
  catatan: z.string().trim().optional(),
  tanggal: z.string().min(1, "Tanggal & jam wajib diisi"),
  items: z.array(kasbonItemSchema).min(1, "Tambahkan minimal 1 barang"),
});

export type KasbonItemValues = z.infer<typeof kasbonItemSchema>;
export type AddKasbonFormValues = z.infer<typeof addKasbonSchema>;
