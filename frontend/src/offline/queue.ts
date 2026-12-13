import { offlineDb } from "./db";

export interface OfflineOperation {
  id?: number;
  clientRef: string;
  type: "TRANSAKSI" | "BAYAR_PIUTANG" | "OTHER";
  payload: Record<string, unknown>;
  createdAt: string;
  status: "pending" | "syncing" | "failed";
  attempts: number;
  lastError?: string;
  nextRetryAt?: number;
}

export async function enqueueOfflineOperation(
  type: "TRANSAKSI" | "BAYAR_PIUTANG",
  payload: Record<string, unknown>
) {
  const clientRef = `OFFLINE-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await offlineDb.operations.add({
    clientRef,
    type,
    payload,
    createdAt: new Date().toISOString(),
    status: "pending",
    attempts: 0,
  });
  return clientRef;
}

export async function getPendingCount(): Promise<number> {
  return offlineDb.operations.where("status").equals("pending").count();
}
