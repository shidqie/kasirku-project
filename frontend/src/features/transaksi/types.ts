export type TransaksiPaymentStatus = "PENDING" | "PAID" | "CANCELLED" | "REFUND";

export type PaymentRecordStatus =
  | "PENDING"
  | "WAITING_VERIFICATION"
  | "SUCCESS"
  | "REJECTED"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED";

export interface TransaksiItemDTO {
  id: string;
  transaksiId: string;
  produkId: string;
  namaProduk: string;
  qty: number;
  harga: number;
  subtotal: number;
  produk?: { id: string; nama: string; sku: string } | null;
}

export interface PaymentDTO {
  id: string;
  paymentReference: string;
  referensiProvider: string | null;
  nomorReferensi: string | null;
  issuer: string | null;
  namaPembayar: string | null;
  transactionId: string | null;
  amount: number;
  method: string;
  qrisType: string | null;
  jenis: "DINAMIS" | "STATIS";
  status: PaymentRecordStatus;
  kedaluwarsaPada: string | null;
  dibayarPada: string | null;
  proofUploadedAt: string | null;
  proofSignedUrl?: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface TransaksiDTO {
  id: string;
  kode: string;
  metodeBayar: string;
  paymentStatus: TransaksiPaymentStatus;
  perluVerifikasi: boolean;
  subtotal: number;
  diskon: number;
  total: number;
  bayar: number;
  kembalian: number;
  catatan: string | null;
  alasanBatal: string | null;
  createdAt: string;
  paidAt: string | null;
  /** Baris sintetis dari antrean offline yang belum tersinkron. */
  offline?: boolean;
  clientRef?: string | null;
  pelanggan?: { id: string; nama: string } | null;
  user?: { id: string; nama: string } | null;
  items: TransaksiItemDTO[];
  payments: PaymentDTO[];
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
  /** Filter transaksi milik satu pelanggan. */
  pelangganId?: string;
  dari?: string;
  sampai?: string;
  perluVerifikasi?: boolean;
  page?: number;
  limit?: number;
  sort?: string;
  order?: string;
}