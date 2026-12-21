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

type QueueListener = () => void;
const queueListeners = new Set<QueueListener>();

export function subscribeQueueChange(listener: QueueListener): () => void {
  queueListeners.add(listener);
  return () => {
    queueListeners.delete(listener);
  };
}

export function notifyQueueChanged(): void {
  queueListeners.forEach((listener) => listener());
}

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
  const timestampMs = createdAt ?? Date.now();
  const createdAtIso = new Date(timestampMs).toISOString();
  const idempotencyKey =
    clientRef ??
    clientTransactionId ??
    `POS-${timestampMs}-${Math.random().toString(36).slice(2, 7)}`;

  const payloadWithRef: Record<string, unknown> = {
    ...payload,
    clientRef: (payload.clientRef as string | undefined) ?? idempotencyKey,
  };

  await offlineDb.operations.add({
    clientRef: idempotencyKey,
    type,
    payload: payloadWithRef,
    createdAt: createdAtIso,
    status: "pending",
    attempts: 0,
  });

  if (type === "TRANSAKSI_CREATE") {
    const items = Array.isArray(payload.items)
      ? (payload.items as Record<string, unknown>[])
      : [];
    const total =
      typeof payload.total === "number" ? Math.round(payload.total) : 0;
    const subtotal =
      typeof payload.subtotal === "number"
        ? Math.round(payload.subtotal)
        : total;
    const discount =
      typeof payload.diskon === "number" ? Math.round(payload.diskon) : 0;
    const metodeRaw = String(payload.metodeBayar ?? "TUNAI").toUpperCase();
    const paymentMethod: "TUNAI" | "QRIS" | "KASBON" =
      metodeRaw === "QRIS"
        ? "QRIS"
        : metodeRaw === "KASBON"
          ? "KASBON"
          : "TUNAI";

    await offlineDb.localTransactions.add({
      clientTransactionId: clientTransactionId ?? idempotencyKey,
      storeId: String(payload.storeId ?? "default"),
      deviceId: String(
        payload.deviceId ??
          (typeof navigator !== "undefined" ? navigator.userAgent : "unknown")
      ),
      cashierId: String(payload.cashierId ?? ""),
      cashierSessionId: idempotencyKey,
      createdAtLocal: createdAtIso,
      items,
      subtotal,
      discount,
      total,
      paymentMethod,
      paymentStatus: "PENDING",
      amountReceived:
        typeof payload.bayar === "number" ? Math.round(payload.bayar) : undefined,
      changeAmount:
        typeof payload.kembalian === "number"
          ? Math.round(payload.kembalian)
          : undefined,
      customerId:
        typeof payload.pelangganId === "string" ? payload.pelangganId : undefined,
      customerName:
        typeof payload.customerName === "string"
          ? payload.customerName
          : undefined,
      clientRef: idempotencyKey,
      syncStatus: "pending",
      retryCount: 0,
      lastSyncAttempt: 0,
      metadata:
        payload.metadata && typeof payload.metadata === "object"
          ? (payload.metadata as Record<string, unknown>)
          : undefined,
    });
  }

  notifyQueueChanged();
  return idempotencyKey;
}

/**
 * Ambil antrean operasi yang siap disinkronkan (tertua lebih dulu).
 */
export async function getPendingOperations(): Promise<
  Array<{
    id: number;
    clientRef: string;
    type: string;
    payload: Record<string, unknown>;
    createdAt: string;
    status: "pending" | "syncing" | "failed";
    attempts: number;
    lastError?: string;
    nextRetryAt?: number;
  }>
> {
  const [pending, failed] = await Promise.all([
    offlineDb.operations.where("status").equals("pending").toArray(),
    offlineDb.operations.where("status").equals("failed").toArray(),
  ]);

  const now = Date.now();
  const antrean = pending
    .concat(failed.filter((op) => !op.nextRetryAt || op.nextRetryAt <= now))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return antrean
    .filter((op): op is typeof op & { id: number } => op.id !== undefined)
    .map((op) => ({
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
    ...(errorCode ? { lastError: errorMessage } : {}),
    attempts: current?.attempts !== undefined ? current.attempts + 1 : 1,
  });
  notifyQueueChanged();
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
  const txList = await offlineDb.localTransactions
    .where("clientTransactionId")
    .equals(clientTransactionId)
    .toArray();
  const first = txList[0];
  if (first?.id !== undefined) {
    await offlineDb.localTransactions.update(first.id, {
      syncStatus: status,
      ...(serverTransactionId ? { serverTransactionId } : {}),
      ...(errorCode ? { errorCode } : {}),
      ...(errorMessage ? { errorMessage } : {}),
      lastSyncAttempt: Date.now(),
      ...(status === "synced" ? { retryCount: 0 } : {}),
    });
  }
}

/**
 * Ambil metadata sinkronisasi terakhir.
 */
export async function getSyncMetadata() {
  return offlineDb.syncMetadata.get("latest");
}

/**
 * Perbarui metadata sinkronisasi.
 */
export async function updateSyncMetadata(
  metadata: Partial<{ lastSync: string; version: number; deviceId: string }>
) {
  const data = {
    id: "latest",
    lastSync: new Date().toISOString(),
    version: 1,
    deviceId:
      typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
    ...metadata,
  };
  await offlineDb.syncMetadata.put(data);
  return data;
}

/**
 * Bersihkan antrean lama yang sudah sukses (> 24 jam).
 */
export async function cleanupSyncedOperations(): Promise<number> {
  const synced = await offlineDb.operations
    .where("status")
    .equals("synced" as "pending")
    .toArray();
  const now = Date.now();
  const lama = synced.filter(
    (op) => now - new Date(op.createdAt).getTime() > 24 * 60 * 60 * 1000
  );

  let deleted = 0;
  for (const op of lama) {
    if (op.id !== undefined) {
      await offlineDb.operations.delete(op.id);
      deleted++;
    }
  }
  if (deleted > 0) notifyQueueChanged();
  return deleted;
}
