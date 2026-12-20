import type { ProdukItem } from "@/features/produk/types/produk-menu.types";

export type ProdukRow = ProdukItem & {
  merek?: string;
  /** Atribut pembeda untuk baris varian (mis. "Strawberry"). */
  atribut?: string | null;
  /** Terisi pada baris induk: jumlah varian */
  varianCount?: number;
  /** Terisi pada baris induk: satuan varian berbeda-beda, stok tidak dijumlah */
  stokCampur?: boolean;
  /** Terisi pada baris varian: id produk induknya */
  varianOf?: string;
};

export type ProdukGroup = { induk: ProdukRow; varian: ProdukRow[] };

export type StokKey = "menipis" | "habis" | "tanpa_barcode";

export type AksiLanjutan = "cetak_barcode" | "riwayat_stok" | "tambah_varian" | "kelola_varian";

export type StatusFilter = "aktif" | "nonaktif" | "semua";
