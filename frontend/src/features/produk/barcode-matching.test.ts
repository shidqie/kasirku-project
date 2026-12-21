import { describe, expect, it } from "vitest";
import { cariKandidatBarcode } from "./service";
import type { Produk, SatuanJual } from "@/types";

const unit = (id: string, barcode: string, hargaJual: number, isDasar: boolean): SatuanJual => ({
  id, produkId: "p1", nama: id, barcode, hargaJual, isDasar,
  faktorKonversi: 1, aktif: true, urutan: isDasar ? 0 : 1,
});

const produk = {
  id: "p1", nama: "Kopi", sku: "KOPI-1", barcode: "08991002111004",
  satuan: "pcs", hargaJual: 2000, aktif: true,
  satuanJual: [unit("pcs", "08991002111004", 2000, true), unit("renceng", "ABC-123", 18000, false)],
} as Produk;

describe("pencocokan hasil scan", () => {
  it("mempertahankan nol awal dan mengembalikan satu hasil dasar", () => {
    const hasil = cariKandidatBarcode([produk], " 08991002111004 ");
    expect(hasil).toHaveLength(1);
    expect(hasil[0].satuan.hargaJual).toBe(2000);
  });

  it("mengambil harga satuan yang dipindai", () => {
    const hasil = cariKandidatBarcode([produk], "abc-123");
    expect(hasil[0].satuan.id).toBe("renceng");
    expect(hasil[0].satuan.hargaJual).toBe(18000);
  });

  it("tidak mencocokkan kode parsial atau produk nonaktif", () => {
    expect(cariKandidatBarcode([produk], "ABC-12")).toEqual([]);
    expect(cariKandidatBarcode([{ ...produk, aktif: false }], "ABC-123")).toEqual([]);
  });
});
