import Dexie, { Table } from "dexie";

export interface OfflineOperation {
  id?: number;
  clientRef: string;        // juga digunakan sebagai Idempotency-Key dan client_id
  type: "TRANSAKSI" | "BAYAR_PIUTANG" | "OTHER";
  payload: Record<string, unknown>;
  createdAt: string;
  status: "pending" | "syncing" | "failed";
  attempts: number;
  lastError?: string;
  nextRetryAt?: number;
}

export interface SyncQueue {
  id: number;
  clientRef: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: string;
}

class KasirkuOfflineDB extends Dexie {
  operations!: Table<OfflineOperation, number>;
  // History tabel untuk dilihat tapi tidak di-retried
  history!: Table<OfflineOperation, number>;

  constructor() {
    super("kasirku_offline_db");
    this.version(2).stores({
      // Versi 1: operations only
      // Versi 2: ditambah history untuk tracking
      operations: "++id, clientRef, type, status, createdAt, attempts, lastError, nextRetryAt",
      history: "++id, clientRef, type, status, createdAt, attempts, lastError",
    });
  }
}

export const offlineDb = new KasirkuOfflineDB();

// Migrasi otomatis dari versi 1 ke versi 2
// (akan berjalan saat db pertama kali dibuka di versi baru)
