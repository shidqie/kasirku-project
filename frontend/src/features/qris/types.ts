export type PaymentStatus =
  | "PENDING"
  | "WAITING_VERIFICATION"
  | "SUCCESS"
  | "REJECTED"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED";

export interface PaymentSettingsConfig {
  qrisEnabled: boolean;
  qrisImageKey: string | null;
  qrisImageUrl: string | null;
  qrisMerchantName: string | null;
  qrisInstruction: string;
  qrisMaxFileSizeMb: number;
  qrisConfigured: boolean;
  cashEnabled: boolean;
  kasbonEnabled: boolean;
}

export interface QrisPaymentRecord {
  id: string;
  paymentReference: string;
  /** Null untuk pembayaran yatim (hasil provider tanpa transaksi). */
  transactionId: string | null;
  referensiProvider?: string | null;
  nomorReferensi?: string | null;
  issuer?: string | null;
  namaPembayar?: string | null;
  jenis?: "DINAMIS" | "STATIS";
  kedaluwarsaPada?: string | null;
  dibayarPada?: string | null;
  amount: number;
  method: "QRIS" | "TUNAI" | "KASBON";
  qrisType: "STATIC" | null;
  status: PaymentStatus;
  proofUrl: string | null;
  proofSignedUrl: string | null;
  proofUploadedAt: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  rejectionReason: string | null;
  createdAt: string;
  transaction?: {
    id: string;
    kode: string;
    total: number;
    createdAt: string;
    paymentStatus?: "PENDING" | "PAID" | "CANCELLED" | "REFUND";
    pelanggan?: { id: string; nama: string } | null;
  } | null;
  verifier?: { id: string; nama: string } | null;
  storeQris?: PaymentSettingsConfig;
}
