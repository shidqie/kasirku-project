export type StatusPiutang = "BELUM_LUNAS" | "SEBAGIAN" | "LUNAS";

export interface PiutangSummaryItem {
  pelangganId: string;
  nama: string;
  telepon?: string | null;
  alamat?: string | null;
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
  produkId?: string | null;
  namaItem: string;
  qty: number;
  harga: number;
  subtotal: number;
  satuan?: string;
  faktorKonversi?: number;
  qtyDasar?: number;
  terbayar: number;
  lunas: boolean;
}

export interface PiutangKasbon {
  id: string;
  kodeBon: string;
  transaksiId?: string | null;
  /** Kasbon manual yang juga tercatat sebagai transaksi di riwayat. */
  manual?: boolean;
  total: number;
  terbayar: number;
  sisa: number;
  status: StatusPiutang;
  catatan?: string | null;
  createdAt: string;
  /** Nama kasir yang mencatat kasbon (baru, opsional sampai backend mengirimnya). */
  kasir?: string | null;
  /** Nama orang yang mengambil barang (baru, opsional sampai backend mengirimnya). */
  diambilOleh?: string | null;
  items: PiutangItemDetail[];
}

export interface PiutangPembayaran {
  id?: string;
  bonId: string;
  kodeBon: string;
  nomorPembayaran: string;
  jumlah: number;
  metode: string;
  tanggal: string | null;
  diterimaOleh: string | null;
  catatan?: string | null;
  /** Uang yang diserahkan pelanggan (baru, opsional). */
  uangDiterima?: number | null;
  /** Kembalian untuk pelanggan (baru, opsional). */
  kembalian?: number | null;
  /** URL foto bukti bayar, dipakai untuk metode QRIS (baru, opsional). */
  buktiUrl?: string | null;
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
  bon: PiutangKasbon[];
  pembayaranPiutang: PiutangPembayaran[];
}