export type Role = "OWNER" | "ADMIN" | "KASIR";

export type StatusAkun = "PENDING" | "ACTIVE" | "REJECTED" | "SUSPENDED";

export interface User {
  id: string;
  email: string;
  nama: string;
  role: Role;
  permissions: string[];
  status?: StatusAkun;
}

export interface Pelanggan {
  id: string;
  nama: string;
  telepon?: string | null;
  alamat?: string | null;
  limitPiutang: number;
}

export interface SatuanJual {
  id: string;
  produkId: string;
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
  barcode?: string | null;
  isDasar: boolean;
  aktif: boolean;
  urutan: number;
}

export interface Produk {
  id: string;
  sku: string;
  barcode?: string | null;
  nama: string;
  kategori: string;
  satuan: string;
  hargaBeli: number;
  hargaJual: number;
  stok: number;
  stokMin: number;
  aktif?: boolean;
  gambar?: string | null;
  foto?: string | null;
  merek?: string | null;
  atribut?: string | null;
  indukId?: string | null;
  satuanJual?: SatuanJual[];
}