export type StatusStok = "AMAN" | "MENIPIS" | "HABIS";

export interface StokRow {
  id: string;
  sku: string;
  barcode: string | null;
  nama: string;
  kategori: string;
  satuan: string;
  hargaBeli: number;
  hargaJual: number;
  stok: number;
  stokMin: number;
  aktif: boolean;
  status: StatusStok;
  perkiraanBesar: { nama: string; faktorKonversi: number; jumlah: number } | null;
  satuanJual?: import("@/types").SatuanJual[];
}

export type TipeMutasiStok = "AWAL" | "MASUK" | "KELUAR" | "OPNAME" | "PENJUALAN" | "PEMBATALAN";

export interface MutasiStok {
  id: string;
  produkId: string;
  tipe: TipeMutasiStok;
  qtyDasar: number;
  stokSesudah: number;
  referensiTipe?: string | null;
  referensiId?: string | null;
  keterangan?: string | null;
  createdAt: string;
}

export type TipeDokumenStok = "MASUK" | "KELUAR" | "OPNAME";
export type StatusDokumenStok = "SELESAI" | "DIBATALKAN" | "DRAFT";
export type AlasanKeluar = "RUSAK" | "KADALUARSA" | "HILANG" | "RETUR" | "PAKAI_SENDIRI" | "LAINNYA";

export interface DokumenStokItem {
  id: string;
  produkId: string;
  produk: {
    id: string;
    nama: string;
    sku: string;
    barcode: string | null;
    satuan: string;
    stok: number;
    hargaJual: number;
    hargaBeli: number;
  };
  satuan: string;
  qty: number;
  faktorKonversi: number;
  qtyDasar: number;
  hargaBeli: number | null;
  stokSistem: number | null;
  stokFisik: number | null;
}

export interface DokumenStok {
  id: string;
  kode: string;
  tipe: TipeDokumenStok;
  tanggal: string;
  supplierId: string | null;
  supplier: { id: string; nama: string } | null;
  alasan: AlasanKeluar | null;
  nomorFaktur: string | null;
  catatan: string | null;
  status: StatusDokumenStok;
  idempotencyKey: string | null;
  dibuatOlehId: string;
  createdAt: string;
  updatedAt: string;
  jumlahItem: number;
  totalQty: number;
  items: DokumenStokItem[];
}

export interface DokumenStokListResponse {
  ok: boolean;
  data: DokumenStok[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const LABEL_TIPE_MUTASI: Record<TipeMutasiStok, string> = {
  AWAL: "Saldo awal",
  MASUK: "Barang masuk",
  KELUAR: "Barang keluar",
  OPNAME: "Stok opname",
  PENJUALAN: "Penjualan",
  PEMBATALAN: "Pembatalan",
};

export const LABEL_ALASAN: Record<AlasanKeluar, string> = {
  RUSAK: "Rusak",
  KADALUARSA: "Kadaluarsa",
  HILANG: "Hilang",
  RETUR: "Retur",
  PAKAI_SENDIRI: "Pakai sendiri",
  LAINNYA: "Lainnya",
};

export const HARI_OPTIONS = [
  { value: 0, label: "Senin" },
  { value: 1, label: "Selasa" },
  { value: 2, label: "Rabu" },
  { value: 3, label: "Kamis" },
  { value: 4, label: "Jumat" },
  { value: 5, label: "Sabtu" },
  { value: 6, label: "Minggu" },
];

export function buatIdempotencyKey(prefix = "stok") {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
