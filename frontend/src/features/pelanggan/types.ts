export interface PelangganAnggota {
  id: string;
  nama: string;
}

export interface PelangganAnggotaPayload {
  id?: string;
  nama: string;
}

export interface PelangganRow {
  id: string;
  nama: string;
  telepon: string | null;
  alamat: string | null;
  catatan?: string | null;
  limitPiutang: number;
  totalPiutang?: number;
  totalTransaksi?: number;
  totalBelanja?: number;
  createdAt?: string;
  anggota?: PelangganAnggota[];
}

export type PelangganDetail = PelangganRow;

/** Alias untuk kode lain yang mungkin masih memakai nama `Pelanggan`. */
export type Pelanggan = PelangganRow;