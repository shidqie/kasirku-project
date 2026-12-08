export type MetodeBayar = "TUNAI" | "QRIS" | "KASBON" | "TRANSFER";

export interface DashboardSummary {
  namaPengguna: string;
  totalHariIni: number;
  tunai: number;
  qris: number;
  jumlahTransaksi: number;
  waitingVerificationQris?: number;
}

export interface PriceChange {
  id: string;
  nama: string;
  hargaBaru: number;
  hargaLama: number;
}

export interface TransactionItem {
  id: string;
  kode: string;
  createdAt: string; // ISO
  metodeBayar: MetodeBayar;
  total: number;
}
