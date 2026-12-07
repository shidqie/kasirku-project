import { offlineDb } from "./db";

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
    synced: 0,
  });
  return clientRef;
}

export async function getPendingCount(): Promise<number> {
  return offlineDb.operations.where("synced").equals(0).count();
}
