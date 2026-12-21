import Dexie, { Table } from "dexie";

export interface OfflineOperation {
  id?: number;
  clientRef: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: "pending" | "syncing" | "failed";
  attempts: number;
  lastError?: string;
  nextRetryAt?: number;
}

export interface ProductSnapshot {
  id: string;
  nama: string;
  sku?: string | null;
  barcode?: string | null;
  kategori?: string | null;
  merek?: string | null;
  hargaJual: number;
  stok: number;
  satuanDasar: string;
  faktorKonversiDasar: number;
  aktif: boolean;
  createdAt?: string;
}

export interface CustomerSnapshot {
  id: string;
  nama: string;
  telepon?: string | null;
  limitPiutang?: number | null;
}

export interface StoreSettingsSnapshot {
  id: "toko";
  namaToko: string;
  alamat?: string | null;
  telepon?: string | null;
  cetakAutomatis: boolean;
  qrisStatisTersedia: boolean;
  qrisImageKey?: string | null;
  cashEnabled: boolean;
  qrisEnabled: boolean;
  kasbonEnabled: boolean;
}

export interface CashierSessionSnapshot {
  id: string;
  userId: string;
  nama: string;
  dimulaiPada: string;
  status: "BUKA" | "TUTUP";
  kasAwal: number;
  kasAkhir?: number | null;
  totalPenjualan: number;
  transaksiCount: number;
}

export interface PromoSnapshot {
  id: string;
  kode: string;
  nama: string;
  tipe: "Persentase" | "Nominal" | "BuyXGetY";
  nilai: number;
  syarat?: string | null;
  aktif: boolean;
  createdAt?: string;
}

export interface SyncMetadata {
  id: string;
  lastSync: string;
  version: number;
  deviceId: string;
}

export interface LocalTransaction {
  id?: number;
  clientTransactionId: string;
  storeId: string;
  deviceId: string;
  cashierId: string;
  cashierSessionId: string;
  createdAtLocal: string;
  items: Record<string, unknown>[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: "TUNAI" | "QRIS" | "KASBON";
  paymentStatus: "PENDING" | "PAID" | "FAILED";
  amountReceived?: number;
  changeAmount?: number;
  customerId?: string;
  customerName?: string;
  clientRef?: string;
  syncStatus: "pending" | "syncing" | "synced" | "failed";
  retryCount: number;
  lastSyncAttempt: number;
  errorCode?: string;
  errorMessage?: string;
  serverTransactionId?: string;
  metadata?: Record<string, unknown>;
}

export class KasirkuOfflineDB extends Dexie {
  operations!: Table<OfflineOperation, number>;
  products!: Table<ProductSnapshot, number>;
  customers!: Table<CustomerSnapshot, number>;
  storeSettings!: Table<StoreSettingsSnapshot, number>;
  cashierSessions!: Table<CashierSessionSnapshot, number>;
  promos!: Table<PromoSnapshot, number>;
  syncMetadata!: Table<SyncMetadata, string>;
  localTransactions!: Table<LocalTransaction, number>;

  constructor() {
    super("kasirku_offline_db");
    this.version(1).stores({
      operations: "++id, clientRef, type, status, createdAt, attempts, lastError, nextRetryAt",
      products: "++id, nama, sku, barcode, kategori, merek, aktif",
      customers: "++id, nama, telepon",
      storeSettings: "id",
      cashierSessions: "++id, userId, nama, status",
      promos: "++id, kode, aktif",
      syncMetadata: "id",
      localTransactions: "++id, clientTransactionId, storeId, deviceId, cashierId, cashierSessionId, createdAtLocal, syncStatus, retryCount",
    });
    this.version(2).stores({
      operations: "++id, clientRef, type, status, createdAt, attempts, lastError, nextRetryAt",
      products: "++id, nama, sku, barcode, kategori, merek, aktif",
      customers: "++id, nama, telepon",
      storeSettings: "id",
      cashierSessions: "++id, userId, nama, status, kasAwal, kasAkhir, totalPenjualan, transaksiCount",
      promos: "++id, kode, aktif",
      syncMetadata: "id",
      localTransactions: "++id, clientTransactionId, storeId, deviceId, cashierId, cashierSessionId, createdAtLocal, syncStatus, retryCount, lastSyncAttempt, errorCode, errorMessage, serverTransactionId",
    });
    this.version(3).stores({
      operations: "++id, clientRef, type, status, createdAt, attempts, lastError, nextRetryAt",
      products: "++id, nama, sku, barcode, kategori, merek, aktif",
      customers: "++id, nama, telepon",
      storeSettings: "id",
      cashierSessions: "++id, userId, nama, status, kasAwal, kasAkhir, totalPenjualan, transaksiCount",
      promos: "++id, kode, aktif",
      syncMetadata: "id",
      localTransactions: "++id, clientTransactionId, storeId, deviceId, cashierId, cashierSessionId, createdAtLocal, items, subtotal, discount, total, paymentMethod, paymentStatus, amountReceived, changeAmount, customerId, customerName, clientRef, syncStatus, retryCount, lastSyncAttempt, lastSync, errorCode, errorMessage, serverTransactionId, metadata",
    });
    this.version(4).stores({
      operations: "++id, clientRef, type, status, createdAt, attempts, lastError, nextRetryAt",
      products: "++id, nama, sku, barcode, kategori, merek, aktif",
      customers: "++id, nama, telepon",
      storeSettings: "id",
      cashierSessions: "++id, userId, nama, status, kasAwal, kasAkhir, totalPenjualan, transaksiCount",
      promos: "++id, kode, aktif",
      syncMetadata: "id",
      localTransactions: "++id, clientTransactionId, storeId, deviceId, cashierId, cashierSessionId, createdAtLocal, syncStatus, retryCount, lastSyncAttempt, errorCode, serverTransactionId",
    });
  }
}

export const offlineDb = new KasirkuOfflineDB();