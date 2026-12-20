import type { ApiProduk } from "@/features/produk/api";
import { buatNamaLengkapVarian, toProdukItem } from "@/features/produk/utils";
import type { ProdukItem } from "@/features/produk/types/produk-menu.types";
import type { ProdukGroup, ProdukRow, StokKey } from "@/features/produk/types/produk-row.types";

export function mapGroup(p: ApiProduk): ProdukGroup {
  const base = toProdukItem(p);
  const rawVarian = Array.isArray(p.varian) ? p.varian : [];
  if (rawVarian.length === 0) {
    return { induk: { ...base, merek: p.merek ?? undefined }, varian: [] };
  }
  const varian: ProdukRow[] = rawVarian.map((v) => ({
    ...toProdukItem(v),
    nama: buatNamaLengkapVarian(p.nama, v.atribut ?? v.nama),
    kategori: v.kategori || base.kategori,
    kategoriId: v.kategori || base.kategoriId,
    merek: p.merek ?? undefined,
    atribut: v.atribut ?? null,
    varianOf: p.id,
  }));
  const satuanSama = varian.every((v) => v.satuan === varian[0].satuan);
  return {
    induk: {
      ...base,
      merek: p.merek ?? undefined,
      varianCount: varian.length,
      stokCampur: !satuanSama,
      satuan: satuanSama ? varian[0].satuan : "",
      stok: satuanSama ? varian.reduce((s, v) => s + v.stok, 0) : 0,
      stokMin: 0,
      hargaBeli: 0,
      hargaJual: 0,
    },
    varian,
  };
}

export function cekKondisi(p: ProdukItem, kondisi?: StokKey): boolean {
  if (!kondisi) return true;
  if (kondisi === "habis") return p.stok <= 0;
  if (kondisi === "menipis") return p.stok > 0 && p.stok <= p.stokMin;
  return p.barcode.trim() === "";
}
