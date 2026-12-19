import { offlineDb } from "./db";

export type OfflineOperationInput = {
  type: "TRANSAKSI_CREATE" | "BAYAR_PIUTANG_CREATE" | "SYNC_METADATA_UPDATE";
  payload: Record<string, unknown>;
  /** Waktu kejadian di klien (epoch ms). Default: sekarang. */
  createdAt?: number;
  /** Dipakai ulang sebagai Idempotency-Key agar tidak dobel saat sinkron. */
  clientRef?: string;
  /** UUID unik untuk transaksi klien (opsional, akan digenerate jika tidak ada clientRef). */
  clientTransactionId?: string;
};

/**
 * Simpan operasi ke IndexedDB antrean.
 * Mengembalikan clientRef yang digunakan untuk idempotensi.
 */
export async function enqueueOfflineOperation({
  type,
  payload,
  createdAt,
  clientRef,
  clientTransactionId,
}: OfflineOperationInput): Promise<string> {
  // Gunakan clientRef sebagai idempotency key jika ada, else generate UUID
  const idempotencyKey =
    clientRef ?? `POS-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // Siapkan data untuk operasi tracking
  await offlineDb.operations.add({
    clientRef: idempotencyKey,
    type: type,
    payload,
    createdAt: new Date(createdAt ?? Date.now()).toISOString(),
    status: "pending",
    attempts: 0,
  });

  // Simpan ke local transactions (data lengkap transaksi)
  const localTx: any = {
    clientTransactionId: clientTransactionId ?? idempotencyKey,
    storeId: (payload as any)?.storeId ?? "default",
    deviceId: (payload as any)?.deviceId ?? navigator.userAgent ?? "unknown",
    cashierId: (payload as any)?.cashierId ?? "",
    cashierSessionId: idempotencyKey,
    createdAtLocal: createdAt ?? String(Date.now()),
    items: (payload as any)?.items ?? [],
    subtotal: (payload as any)?.subtotal ?? 0,
    discount: (payload as any)?.diskon ?? 0,
    total: (payload as any)?.total ?? 0,
    paymentMethod: (payload as any)?.paymentMethod ?? "TUNAI",
    paymentStatus: "PENDING",
    amountReceived: (payload as any)?.amountReceived,
    changeAmount: (payload as any)?.changeAmount,
    customerId: (payload as any)?.customerId,
    customerName: (payload as any)?.customerName,
    clientRef: idempotencyKey,
    syncStatus: "pending",
    retryCount: 0,
    lastSyncAttempt: Date.now(),
    errorCode: undefined,
    errorMessage: undefined,
    serverTransactionId: undefined,
    metadata: (payload as any)?.metadata,
  };

  await offlineDb.localTransactions.add(localTx);

  return idempotencyKey;
}

/**
 * Ambil antrean operasi pending.
 */
export async function getPendingOperations(): Promise<Array<{
  id: number;
  clientRef: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: "pending" | "syncing" | "failed";
  attempts: number;
  lastError?: string;
  nextRetryAt?: number;
}>> {
  const pending = await offlineDb.operations.where("status").equals("pending").toArray();
  const failed = await offlineDb.operations.where("status").equals("failed").toArray();

  const now = Date.now();
  const antrean: any[] = pending
    .concat(
      failed.filter((op: any) => !op.nextRetryAt || op.nextRetryAt <= now)
    )
    .sort((a: any, b: any) => a.createdAt.localeCompare(b.createdAt));

  return antrean.map((op: any) => ({
    id: op.id,
    clientRef: op.clientRef,
    type: op.type,
    payload: op.payload,
    createdAt: op.createdAt,
    status: op.status,
    attempts: op.attempts ?? 0,
    lastError: op.lastError,
    nextRetryAt: op.nextRetryAt,
  }));
}

/**
 * Perbarui status operasi setelah sinkronisasi.
 */
export async function updateOperationStatus(
  id: number,
  status: "pending" | "syncing" | "failed",
  errorCode?: string,
  errorMessage?: string
) {
  const current = await offlineDb.operations.get(id);
  await offlineDb.operations.update(id, {
    status,
    ...(errorCode && { lastError: errorMessage }),
    attempts: current?.attempts !== undefined ? current.attempts + 1 : 1,
  });
}

/**
 * Tandai transaksi lokal sebagai synced/failed.
 */
export async function updateLocalTransactionStatus(
  clientTransactionId: string,
  status: "synced" | "failed",
  serverTransactionId?: string,
  errorCode?: string,
  errorMessage?: string
) {
  const txRef = offlineDb.localTransactions.where("clientTransactionId").equals(clientTransactionId);
  const txList: any[] = await txRef.toArray();
  if (txList.length > 0) {
    await offlineDb.localTransactions.update(txList[0].id, {
      syncStatus: status,
      ...(serverTransactionId && { serverTransactionId }),
      ...(errorCode && { errorCode, errorMessage }),
      lastSyncAttempt: Date.now(),
      ...(status === "synced" && { retryCount: 0 }),
    });
  }
}

/**
 * Ambil metadata sinkronisasi terakhir.
 */
export async function getSyncMetadata(): Promise<any> {
  const results: any[] = await offlineDb.syncMetadata.toArray();
  return results.length > 0 ? results[results.length - 1] : undefined;
}

/**
 * Perbarui metadata sinkronisasi.
 */
export async function updateSyncMetadata(
  metadata: Partial<{ lastSync: string; version: number; deviceId: string }>
): Promise<any> {
  const existing = await getSyncMetadata();

  const data: any = {
    lastSync: new Date().toISOString(),
    version: 1,
    deviceId: navigator.userAgent ?? "unknown",
    ...metadata,
  };

  if (existing) {
    await offlineDb.syncMetadata.update(existing.id, data);
    return data;
  } else {
    await offlineDb.syncMetadata.add(data);
    return data;
  }
}

/**
 * Bersihkan antrean lama yang sudah sukses.
 */
export async function cleanupSyncedOperations(): Promise<number> {
  const synced: any[] = await offlineDb.operations.where("status").equals("synced").toArray();
  const now = Date.now();
  const lama = synced.filter((op: any) => now - new Date(op.createdAt).getTime() > 24 * 60 * 60 * 1000);

  let deleted = 0;
  for (const op of lama) {
    await offlineDb.operations.delete(op.id);
    deleted++;
  }

  return deleted;
}

/**
 * Jalankan sinkronisasi paksa (hanya local atau lengkap).
 */
export async function forceSync(
  options: { hanyaLocal?: boolean }
): Promise<{ localProcessed: number; serverProcessed: number }> {
  if (options.hanyaLocal) {
    const localTxList: any[] = await offlineDb.localTransactions.where("syncStatus").equals("pending").toArray();
    let processed = 0;
    for (const tx of localTxList) {
      await offlineDb.localTransactions.update(tx.id, { syncStatus: "syncing" });
      processed += 1;
    }
    return { localProcessed: processed, serverProcessed: 0 };
  }

  const result: any = await startSyncEngine();
  return { localProcessed: result.localProcessed ?? 0, serverProcessed: result.serverProcessed ?? 0 };
}

/**
 * Engine sinkronisasi internal.
 */
async function startSyncEngine(): Promise<{ localProcessed: number; serverProcessed: number }> {
  // Sederhana: hanya tandai beberapa operasi sebagai syncing
  const antrean: any[] = await offlineDb.operations.where("status").equals("pending").toArray();
  let processed = 0;
  for (const op of antrean.slice(0, 5)) { // Limit 5 per cycle
    await offlineDb.operations.update(op.id, { status: "syncing" });
    processed++;
  }
  return { localProcessed: processed, serverProcessed: 0 };
}