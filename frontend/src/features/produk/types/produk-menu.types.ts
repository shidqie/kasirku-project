export interface HargaBertingkat {
  eceran: number;
  grosir: number;
  member: number;
}

import type { SatuanJual } from "@/types";

export interface ProdukItem {
  id: string;
  foto?: string;
  nama: string;
  sku: string;
  barcode: string;
  kategoriId: string;
  kategori: string;
  satuanId: string;
  satuan: string;
  hargaBeli: number;
  hargaJual: number;
  hargaBertingkat?: HargaBertingkat;
  stok: number;
  stokMin: number;
  aktif: boolean;
  satuanJual?: SatuanJual[];
}

export interface SatuanItem {
  id: string;
  nama: string;
  singkatan: string;
}

export interface KonversiSatuanItem {
  id: string;
  produkId: string;
  satuanId: string;
  satuanNama: string;
  satuanSingkatan: string;
  nilaiKonversi: number;
  hargaJual: number;
  barcode?: string;
}

export interface KategoriItem {
  id: string;
  nama: string;
  deskripsi: string;
  warna: string;
  ikon: string;
  urutan: number;
  aktif: boolean;
  parentId?: string | null;
}

export type JenisPromo =
  | "DISKON_PERSEN"
  | "DISKON_NOMINAL"
  | "BELI_X_GRATIS_Y"
  | "BUNDLING"
  | "MIN_BELANJA"
  | "GROSIR_QTY";

export type StatusPromo = "AKTIF" | "TERJADWAL" | "BERAKHIR" | "NONAKTIF";

export interface PromoItem {
  id: string;
  nama: string;
  deskripsi: string;
  kodePromo?: string;
  jenis: JenisPromo;
  nilaiDiskon: number;
  beliQty?: number;
  gratisQty?: number;
  berlakuUntuk: "SEMUA" | "KATEGORI" | "PRODUK";
  targetIds: string[];
  targetLabel: string;
  minBelanja: number;
  minQty: number;
  maksPemakaian: number;
  jumlahPemakaian: number;
  khususMember: boolean;
  tanggalMulai: string;
  tanggalSelesai: string;
  hariTertentu: string[];
  jamMulai?: string;
  jamSelesai?: string;
  prioritas: number;
  bisaDigabung: boolean;
  status: StatusPromo;
}

export interface RiwayatHargaItem {
  id: string;
  tanggal: string;
  produkId: string;
  produkNama: string;
  kategori: string;
  hargaLama: number;
  hargaBaru: number;
  selisih: number;
  diubahOleh: string;
  alasan: string;
}

export const INITIAL_SATUAN: SatuanItem[] = [
  { id: "sat-1", nama: "Pieces", singkatan: "Pcs" },
  { id: "sat-2", nama: "Box", singkatan: "Box" },
  { id: "sat-3", nama: "Dus / Karton", singkatan: "Dus" },
  { id: "sat-4", nama: "Pak", singkatan: "Pak" },
  { id: "sat-5", nama: "Lusin", singkatan: "Lsn" },
  { id: "sat-6", nama: "Kilogram", singkatan: "Kg" },
  { id: "sat-7", nama: "Gram", singkatan: "Gr" },
  { id: "sat-8", nama: "Liter", singkatan: "Ltr" },
];

export const INITIAL_KATEGORI: KategoriItem[] = [
  {
    id: "kat-1",
    nama: "Kopi Sachet",
    deskripsi: "Aneka kopi instan dan minuman seduh kemasan sachet",
    warna: "#D97706",
    ikon: "Coffee",
    urutan: 1,
    aktif: true,
    parentId: null,
  },
  {
    id: "kat-2",
    nama: "Minuman",
    deskripsi: "Minuman botol, kaleng, dan teh siap minum",
    warna: "#3B82F6",
    ikon: "CupSoda",
    urutan: 2,
    aktif: true,
    parentId: null,
  },
  {
    id: "kat-3",
    nama: "Sembako",
    deskripsi: "Kebutuhan pokok harian seperti beras, gula, dan minyak",
    warna: "#16A34A",
    ikon: "Wheat",
    urutan: 3,
    aktif: true,
    parentId: null,
  },
  {
    id: "kat-4",
    nama: "Makanan Ringan",
    deskripsi: "Camilan, biskuit, keripik, dan wafer",
    warna: "#8B5CF6",
    ikon: "Cookie",
    urutan: 4,
    aktif: true,
    parentId: null,
  },
  {
    id: "kat-5",
    nama: "Perawatan Diri",
    deskripsi: "Sabun mandi, sampo, pasta gigi, dan kebutuhan mandi",
    warna: "#EC4899",
    ikon: "Sparkles",
    urutan: 5,
    aktif: true,
    parentId: null,
  },
  {
    id: "kat-6",
    nama: "Bumbu Dapur",
    deskripsi: "Kecap, saus, penyedap rasa, dan rempah kemasan",
    warna: "#DC2626",
    ikon: "Utensils",
    urutan: 6,
    aktif: true,
    parentId: null,
  },
];

export const INITIAL_PRODUK: ProdukItem[] = [
  {
    id: "prd-1",
    nama: "ABC Kopi Susu Gula Aren",
    sku: "PRD-KOP-001",
    barcode: "8991002111080",
    kategoriId: "kat-1",
    kategori: "Kopi Sachet",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 1500,
    hargaJual: 2000,
    hargaBertingkat: { eceran: 2000, grosir: 1800, member: 1900 },
    stok: 48,
    stokMin: 10,
    aktif: true,
  },
  {
    id: "prd-2",
    nama: "ABC Klepon Sachet",
    sku: "PRD-KOP-002",
    barcode: "8991002133822",
    kategoriId: "kat-1",
    kategori: "Kopi Sachet",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 1800,
    hargaJual: 2500,
    hargaBertingkat: { eceran: 2500, grosir: 2200, member: 2300 },
    stok: 8,
    stokMin: 10,
    aktif: true,
  },
  {
    id: "prd-3",
    nama: "Adem Sari Ching Ku Kaleng",
    sku: "PRD-MIN-001",
    barcode: "8992772101012",
    kategoriId: "kat-2",
    kategori: "Minuman",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 4800,
    hargaJual: 6000,
    hargaBertingkat: { eceran: 6000, grosir: 5500, member: 5800 },
    stok: 24,
    stokMin: 6,
    aktif: true,
  },
  {
    id: "prd-4",
    nama: "Teh Botol Sosro 450ml",
    sku: "PRD-MIN-002",
    barcode: "8996001600146",
    kategoriId: "kat-2",
    kategori: "Minuman",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 3800,
    hargaJual: 5000,
    stok: 0,
    stokMin: 12,
    aktif: true,
  },
  {
    id: "prd-5",
    nama: "Beras Ramos Setra 5Kg",
    sku: "PRD-SMB-001",
    barcode: "8990001000051",
    kategoriId: "kat-3",
    kategori: "Sembako",
    satuanId: "sat-4",
    satuan: "Pak",
    hargaBeli: 67000,
    hargaJual: 75000,
    hargaBertingkat: { eceran: 75000, grosir: 72000, member: 73500 },
    stok: 15,
    stokMin: 5,
    aktif: true,
  },
  {
    id: "prd-6",
    nama: "Gula Pasir Gulaku 1Kg",
    sku: "PRD-SMB-002",
    barcode: "8993189000112",
    kategoriId: "kat-3",
    kategori: "Sembako",
    satuanId: "sat-6",
    satuan: "Kg",
    hargaBeli: 14500,
    hargaJual: 17000,
    stok: 4,
    stokMin: 5,
    aktif: true,
  },
  {
    id: "prd-7",
    nama: "Minyak Goreng Bimoli 1L",
    sku: "PRD-SMB-003",
    barcode: "8990003000119",
    kategoriId: "kat-3",
    kategori: "Sembako",
    satuanId: "sat-8",
    satuan: "Ltr",
    hargaBeli: 18500,
    hargaJual: 21000,
    stok: 20,
    stokMin: 8,
    aktif: true,
  },
  {
    id: "prd-8",
    nama: "Indomie Goreng Original",
    sku: "PRD-MKN-001",
    barcode: "8998866200578",
    kategoriId: "kat-4",
    kategori: "Makanan Ringan",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 2600,
    hargaJual: 3200,
    hargaBertingkat: { eceran: 3200, grosir: 2950, member: 3000 },
    stok: 120,
    stokMin: 20,
    aktif: true,
  },
  {
    id: "prd-9",
    nama: "Chitato Sapi Panggang 68g",
    sku: "PRD-MKN-002",
    barcode: "8998866103114",
    kategoriId: "kat-4",
    kategori: "Makanan Ringan",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 8500,
    hargaJual: 11000,
    stok: 14,
    stokMin: 5,
    aktif: true,
  },
  {
    id: "prd-10",
    nama: "Lifebuoy Sabun Batang 70g",
    sku: "PRD-PRW-001",
    barcode: "8999999001124",
    kategoriId: "kat-5",
    kategori: "Perawatan Diri",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 3200,
    hargaJual: 4500,
    stok: 0,
    stokMin: 6,
    aktif: true,
  },
  {
    id: "prd-11",
    nama: "Pepsodent Pasta Gigi 120g",
    sku: "PRD-PRW-002",
    barcode: "8999999023416",
    kategoriId: "kat-5",
    kategori: "Perawatan Diri",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 8000,
    hargaJual: 10500,
    stok: 18,
    stokMin: 5,
    aktif: true,
  },
  {
    id: "prd-12",
    nama: "Kecap Manis Bango 135ml",
    sku: "PRD-BMB-001",
    barcode: "8999999501235",
    kategoriId: "kat-6",
    kategori: "Bumbu Dapur",
    satuanId: "sat-1",
    satuan: "Pcs",
    hargaBeli: 9200,
    hargaJual: 11500,
    stok: 9,
    stokMin: 5,
    aktif: false,
  },
];

export const INITIAL_KONVERSI: KonversiSatuanItem[] = [
  {
    id: "konv-1",
    produkId: "prd-8",
    satuanId: "sat-3",
    satuanNama: "Dus / Karton",
    satuanSingkatan: "Dus",
    nilaiKonversi: 40,
    hargaJual: 118000,
    barcode: "8998866200579",
  },
  {
    id: "konv-2",
    produkId: "prd-1",
    satuanId: "sat-4",
    satuanNama: "Pak",
    satuanSingkatan: "Pak",
    nilaiKonversi: 10,
    hargaJual: 18000,
  },
];

export const INITIAL_PROMO: PromoItem[] = [
  {
    id: "prm-1",
    nama: "Diskon Akhir Pekan Minuman",
    deskripsi: "Potongan 10% untuk semua produk kategori Minuman setiap Sabtu & Minggu.",
    kodePromo: "SEGAR10",
    jenis: "DISKON_PERSEN",
    nilaiDiskon: 10,
    berlakuUntuk: "KATEGORI",
    targetIds: ["kat-2"],
    targetLabel: "Minuman",
    minBelanja: 50000,
    minQty: 1,
    maksPemakaian: 200,
    jumlahPemakaian: 42,
    khususMember: false,
    tanggalMulai: "2026-12-01",
    tanggalSelesai: "2026-12-31",
    hariTertentu: ["Sabtu", "Minggu"],
    prioritas: 1,
    bisaDigabung: false,
    status: "AKTIF",
  },
  {
    id: "prm-2",
    nama: "Beli 5 Gratis 1 Indomie Goreng",
    deskripsi: "Beli 5 pcs Indomie Goreng Original gratis 1 pcs.",
    jenis: "BELI_X_GRATIS_Y",
    nilaiDiskon: 0,
    beliQty: 5,
    gratisQty: 1,
    berlakuUntuk: "PRODUK",
    targetIds: ["prd-8"],
    targetLabel: "Indomie Goreng Original",
    minBelanja: 0,
    minQty: 5,
    maksPemakaian: 500,
    jumlahPemakaian: 118,
    khususMember: false,
    tanggalMulai: "2026-12-01",
    tanggalSelesai: "2026-12-25",
    hariTertentu: [],
    prioritas: 2,
    bisaDigabung: true,
    status: "AKTIF",
  },
  {
    id: "prm-3",
    nama: "Potongan Belanja Sembako Rp 5.000",
    deskripsi: "Diskon langsung Rp 5.000 untuk minimal belanja Rp 100.000.",
    kodePromo: "HEMAT5K",
    jenis: "MIN_BELANJA",
    nilaiDiskon: 5000,
    berlakuUntuk: "SEMUA",
    targetIds: [],
    targetLabel: "Seluruh transaksi",
    minBelanja: 100000,
    minQty: 1,
    maksPemakaian: 100,
    jumlahPemakaian: 0,
    khususMember: true,
    tanggalMulai: "2026-12-20",
    tanggalSelesai: "2027-01-05",
    hariTertentu: [],
    prioritas: 1,
    bisaDigabung: false,
    status: "TERJADWAL",
  },
  {
    id: "prm-4",
    nama: "Happy Hour Kopi Sachet",
    deskripsi: "Diskon Rp 500 per sachet setiap pukul 14:00 - 17:00.",
    jenis: "DISKON_NOMINAL",
    nilaiDiskon: 500,
    berlakuUntuk: "KATEGORI",
    targetIds: ["kat-1"],
    targetLabel: "Kopi Sachet",
    minBelanja: 0,
    minQty: 2,
    maksPemakaian: 150,
    jumlahPemakaian: 67,
    khususMember: false,
    tanggalMulai: "2026-11-01",
    tanggalSelesai: "2026-11-30",
    hariTertentu: [],
    jamMulai: "14:00",
    jamSelesai: "17:00",
    prioritas: 3,
    bisaDigabung: true,
    status: "BERAKHIR",
  },
  {
    id: "prm-5",
    nama: "Harga Grosir Minuman Minimal 10 Pcs",
    deskripsi: "Potongan 8% untuk pembelian minimal 10 pcs.",
    jenis: "GROSIR_QTY",
    nilaiDiskon: 8,
    berlakuUntuk: "KATEGORI",
    targetIds: ["kat-2"],
    targetLabel: "Minuman",
    minBelanja: 0,
    minQty: 10,
    maksPemakaian: 0,
    jumlahPemakaian: 12,
    khususMember: false,
    tanggalMulai: "2026-12-01",
    tanggalSelesai: "2026-12-31",
    hariTertentu: [],
    prioritas: 2,
    bisaDigabung: false,
    status: "NONAKTIF",
  },
];

export const INITIAL_RIWAYAT_HARGA: RiwayatHargaItem[] = [
  {
    id: "rh-1",
    tanggal: "2026-12-12 09:30",
    produkId: "prd-6",
    produkNama: "Gula Pasir Gulaku 1Kg",
    kategori: "Sembako",
    hargaLama: 16000,
    hargaBaru: 17000,
    selisih: 1000,
    diubahOleh: "Owner",
    alasan: "Kenaikan harga supplier",
  },
  {
    id: "rh-2",
    tanggal: "2026-12-10 14:15",
    produkId: "prd-8",
    produkNama: "Indomie Goreng Original",
    kategori: "Makanan Ringan",
    hargaLama: 3000,
    hargaBaru: 3200,
    selisih: 200,
    diubahOleh: "Admin Toko",
    alasan: "Penyesuaian margin kuartal IV",
  },
  {
    id: "rh-3",
    tanggal: "2026-12-08 11:00",
    produkId: "prd-7",
    produkNama: "Minyak Goreng Bimoli 1L",
    kategori: "Sembako",
    hargaLama: 22000,
    hargaBaru: 21000,
    selisih: -1000,
    diubahOleh: "Owner",
    alasan: "Promo harga kompetitif",
  },
];

export interface DummyVarianItem {
  id: string;
  nama: string;
  sku: string;
  barcode: string;
  stok: number;
  hargaBeli: number;
  hargaJual: number;
}

export interface DummyProdukDenganVarian {
  id: string;
  nama: string;
  merek: string;
  kategori: string;
  varian: DummyVarianItem[];
}

export const INITIAL_PRODUK_VARIAN_DUMMY: DummyProdukDenganVarian[] = [
  {
    id: "prd-var-1",
    nama: "Cimory Yogurt",
    merek: "Cimory",
    kategori: "Minuman",
    varian: [
      {
        id: "var-1",
        nama: "Strawberry",
        sku: "CMY-STR-01",
        barcode: "8997001000011",
        stok: 30,
        hargaBeli: 65000,
        hargaJual: 80000,
      },
      {
        id: "var-2",
        nama: "Blueberry",
        sku: "CMY-BLU-02",
        barcode: "8997001000028",
        stok: 25,
        hargaBeli: 70000,
        hargaJual: 85000,
      },
      {
        id: "var-3",
        nama: "Original",
        sku: "CMY-ORI-03",
        barcode: "8997001000035",
        stok: 20,
        hargaBeli: 65000,
        hargaJual: 80000,
      },
    ],
  },
];
