export type StatusPiutang = "BELUM_LUNAS" | "SEBAGIAN" | "LUNAS";

export interface PiutangSummaryItem {
  pelangganId: string;
  nama: string;
  telepon?: string | null;
  limitPiutang: number;
  totalPiutang: number;
  totalTerbayar: number;
  totalSisa: number;
  jumlahBonAktif: number;
}

export interface PiutangListResponse {
  ringkasan: {
    totalSisa: number;
    totalTerbayar: number;
    jumlahPelanggan: number;
  };
  items: PiutangSummaryItem[];
}

export interface PiutangItemDetail {
  id: string;
  namaItem: string;
  qty: number;
  harga: number;
  subtotal: number;
  terbayar: number;
  lunas: boolean;
}

export interface PiutangBon {
  id: string;
  kodeBon: string;
  total: number;
  terbayar: number;
  sisa: number;
  status: StatusPiutang;
  catatan?: string | null;
  createdAt: string;
  items: PiutangItemDetail[];
}

export interface PiutangDetailResponse {
  pelanggan: {
    id: string;
    nama: string;
    telepon?: string | null;
    alamat?: string | null;
    limitPiutang: number;
  };
  totalSisa: number;
  bon: PiutangBon[];
}
