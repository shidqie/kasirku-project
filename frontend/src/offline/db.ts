import Dexie, { Table } from "dexie";

export interface OfflineOperation {
  id?: number;
  clientRef: string;
  type: "TRANSAKSI" | "BAYAR_PIUTANG";
  payload: Record<string, unknown>;
  createdAt: string;
  synced: number;
}

class KasirkuOfflineDB extends Dexie {
  operations!: Table<OfflineOperation, number>;

  constructor() {
    super("kasirku_offline_db");
    this.version(1).stores({
      operations: "++id, clientRef, type, synced, createdAt",
    });
  }
}

export const offlineDb = new KasirkuOfflineDB();
