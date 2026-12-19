export type MetodeBayar = "TUNAI" | "QRIS" ;
export interface DashboardSummary {
  namaPengguna: string;
  totalHariIni: number;
  tunai: number;
  qris: number;
  jumlahTransaksi: number;
  waitingVerificationQris?: number;
  stokMenipis?: number;
  stokHabis?: number;
  supplierDatangHariIni?: number;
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
