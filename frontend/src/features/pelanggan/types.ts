// Kontrak data mengikuti field berbahasa Indonesia dari backend (/api/pelanggan).
// Kalau nama field di backend berbeda, ubah HANYA di file ini dan api.ts.
export type StatusPelanggan = "AKTIF" | "NONAKTIF";

export interface Pelanggan {
  id: string;
  nama: string;
  telepon?: string | null;
  alamat?: string | null;
  limitPiutang: number;
  catatan?: string | null;
  status: StatusPelanggan;
  totalTransaksi: number;
  totalBelanja: number;
  totalHutang: number;
  createdAt: string;
}

export interface PelangganListParams {
  search?: string;
  status?: StatusPelanggan | "";
  page?: number;
  pageSize?: number;
}

export interface PelangganListResult {
  items: Pelanggan[];
  total: number;
}

export interface PelangganRow {
  id: string;
  nama: string;
  telepon?: string | null;
  alamat?: string | null;
  limitPiutang?: number;
  catatan?: string | null;
  totalTransaksi?: number;
  totalBelanja?: number;
  createdAt?: string;
}