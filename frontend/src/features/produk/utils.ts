import type { Produk, SatuanJual } from "@/types";
import type { ProdukItem } from "./types/produk-menu.types";

/** Samakan bentuk produk API ke tipe tampilan yang dipakai halaman non-kasir. */
export function toProdukItem(p: Produk): ProdukItem {
  return {
    id: p.id,
    nama: p.nama,
    sku: p.sku,
    barcode: p.barcode ?? "",
    kategoriId: p.kategori || "Umum",
    kategori: p.kategori || "Umum",
    satuanId: p.satuan || "Pcs",
    satuan: p.satuan || "Pcs",
    hargaBeli: p.hargaBeli ?? 0,
    hargaJual: p.hargaJual ?? 0,
    stok: p.stok ?? 0,
    stokMin: p.stokMin ?? 5,
    aktif: p.aktif ?? true,
    foto: p.foto ?? p.gambar ?? undefined,
    satuanJual: p.satuanJual,
  };
}

/** Nama lengkap varian; nama induk tidak ditambahkan dua kali. */
export function buatNamaLengkapVarian(namaInduk: string, namaVarian: string): string {
  const induk = namaInduk.trim();
  const v = namaVarian.trim();
  if (!v) return induk;
  if (v.toLowerCase().startsWith(induk.toLowerCase())) return v;
  return `${induk} ${v}`;
}

/**
 * Satuan jual aktif milik produk. Produk lama tanpa baris satuan jual
 * mendapat satu satuan dasar virtual dari field produk.
 */
export function daftarSatuanJual(
  p: Pick<Produk, "id" | "satuan" | "hargaJual" | "barcode" | "satuanJual">
): SatuanJual[] {
  const aktif = (p.satuanJual ?? [])
    .filter((s) => s.aktif !== false)
    .sort((a, b) => a.urutan - b.urutan);
  if (aktif.length > 0) {
    const base = aktif.find((s) => s.isDasar) ?? aktif[0];
    return [base, ...aktif.filter((s) => s.id !== base.id)];
  }
  return [
    {
      id: "",
      produkId: p.id,
      nama: p.satuan || "pcs",
      faktorKonversi: 1,
      hargaJual: p.hargaJual ?? 0,
      barcode: p.barcode ?? null,
      isDasar: true,
      aktif: true,
      urutan: 0,
    },
  ];
}
