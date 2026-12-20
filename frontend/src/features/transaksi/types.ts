export interface TransaksiItemDTO {
  id: string;
  transaksiId: string;
  produkId: string;
  namaProduk: string;
  qty: number;
  harga: number;
  subtotal: number;
  produk?: { id: string; nama: string; sku: string } | null;

  /** Satuan jual saat transaksi (snapshot, tidak berubah walau master satuan diedit). */
  satuanJualId?: string | null;
  satuan?: string | null; // "Renceng"
  jumlahJual?: number | null; // 2  → "2 Renceng"
  faktorKonversi?: number | null; // 10 → faktor konversi saat transaksi
  hargaSatuan?: number | null; // 18000 per renceng
  qtyDasar?: number | null; // 20 → jumlah stok dasar yang terpotong
}

export type TransaksiPaymentStatus =
  | "PENDING"
  | "PAID"
  | "CANCELLED"
  | "REFUND";

export type PaymentRecordStatus =
  | "PENDING"
  | "WAITING_VERIFICATION"
  | "SUCCESS"
  | "REJECTED"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED";

export interface PaymentDTO {
  id: string;
  transaksiId?: string;
  transactionId?: string | null;
  method: string; // "QRIS", dll.
  jenis?: "DINAMIS" | "STATIS" | string | null;
  status: PaymentRecordStatus;
  amount: number;
  issuer?: string | null;
  namaPembayar?: string | null;
  nomorReferensi?: string | null;
  referensiProvider?: string | null;
  paymentReference?: string | null;
  qrisType?: string | null;
  rejectionReason?: string | null;
  proofSignedUrl?: string | null;
  proofUploadedAt?: string | null;
  verifiedAt?: string | null;
  dibayarPada?: string | null;
  kedaluwarsaPada?: string | null;
  createdAt: string;
}

export interface TransaksiDTO {
  id: string;
  kode: string;
  createdAt: string;
  paidAt?: string | null;
  paymentStatus: TransaksiPaymentStatus;
  metodeBayar: string; // samakan dengan tipe yang dipakai MetodeBayarBadge
  subtotal: number;
  diskon: number;
  total: number;
  bayar: number;
  kembalian: number;
  pelanggan?: { id: string; nama: string; telepon?: string | null } | null;
  user?: { id: string; nama: string } | null;
  items: TransaksiItemDTO[];
  payments: PaymentDTO[];
  perluVerifikasi?: boolean;
  catatan?: string | null;
  alasanBatal?: string | null;
  clientRef?: string | null;
  /** Baris sintetis dari antrean offline yang belum tersinkron. */
  offline?: boolean;
}

export interface TransaksiRingkasan {
  totalPenjualan: number;
  jumlahTransaksi: number;
  totalQris: number;
  menungguPembayaran: number;
}

export interface TransaksiListResponse {
  ok: boolean;
  data: TransaksiDTO[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  ringkasan: TransaksiRingkasan;
}

export interface TransaksiListParams {
  q?: string;
  status?: string;
  metode?: string;
  kasirId?: string;
  pelangganId?: string;
  dari?: string;
  sampai?: string;
  perluVerifikasi?: boolean;
  page?: number;
  limit?: number;
  sort?: string;
  order?: string;
}