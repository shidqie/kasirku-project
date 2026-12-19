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
  /** Total nilai seluruh kasbon (langsung + piutang = totalBelanja). */
  totalPiutang?: number;
  /** Sisa piutang yang belum lunas. */
  sisaPiutang?: number;
  /** Total kunjungan gabungan (langsung + piutang). */
  totalTransaksi?: number;
  totalBelanja?: number;
  jumlahLangsung?: number;
  totalLangsung?: number;
  jumlahPiutang?: number;
  jumlahTotal?: number;
  terakhirBelanja?: string | null;
  frekuensi30?: number;
  frekuensi90?: number;
  frekuensiPeriode?: number;
  periode?: "30d" | "90d" | "all";
  createdAt?: string;
  anggota?: PelangganAnggota[];
}

/** Ambang batas filter "Sering belanja" (satu sumber untuk halaman & profil). */
export const PELANGGAN_THRESHOLDS = {
  setiaMinKunjungan30: 4,
  sesekaliMinKunjungan30: 1,
  tidakAktifHari: 90,
} as const;

export type PelangganDetail = PelangganRow;

/** Alias untuk kode lain yang mungkin masih memakai nama `Pelanggan`. */
export type Pelanggan = PelangganRow;