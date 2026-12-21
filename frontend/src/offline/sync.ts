import { ApiError, apiFetch } from "@/lib/api-client";
import { offlineDb, type OfflineOperation } from "./db";
import {
  notifyQueueChanged,
  updateLocalTransactionStatus,
  updateSyncMetadata,
} from "./queue";

let isSyncing = false;

const RETRY_BASE_MS = 60_000;
const RETRY_MAX_MS = 30 * 60_000;
/** Penanda agar konflik data tidak di-retry otomatis tanpa pemeriksaan admin. */
export const CONFLICT_RETRY_BLOCKED = Number.MAX_SAFE_INTEGER;

export type SyncHealth = "ONLINE" | "OFFLINE" | "ERROR" | "UNAUTHORIZED";

export interface SyncResult {
  processed: number;
  failed: number;
  conflicts: number;
  health: SyncHealth;
  lastError?: string;
}

type SyncListener = (syncing: boolean) => void;
const syncListeners = new Set<SyncListener>();

export function subscribeSyncing(listener: SyncListener): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

function setSyncing(next: boolean) {
  isSyncing = next;
  syncListeners.forEach((cb) => cb(next));
}

export function isSyncInProgress(): boolean {
  return isSyncing;
}

export function backoffFor(attempts: number): number {
  return Math.min(RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1), RETRY_MAX_MS);
}

/**
 * Konflik validasi/bisnis (400/403/404/409/422) tidak boleh diulang otomatis
 * tanpa tinjauan admin. Kegagalan jaringan/5xx/429 dianggap sementara.
 */
export function isConflictError(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  return [400, 403, 404, 409, 422].includes(err.status);
}

export function isUnauthorizedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}

export function endpointForOperation(op: {
  type: string;
  payload: Record<string, unknown>;
}): string {
  if (op.type === "BAYAR_PIUTANG" || op.type === "BAYAR_PIUTANG_CREATE") {
    return `/piutang/${encodeURIComponent(String(op.payload.pelangganId ?? ""))}/bayar`;
  }
  return "/transaksi";
}

function buildPayload(op: OfflineOperation): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...op.payload };
  const isBayarPiutang =
    op.type === "BAYAR_PIUTANG" || op.type === "BAYAR_PIUTANG_CREATE";

  if (op.clientRef) {
    if (isBayarPiutang) {
      if (!payload.idempotencyKey) payload.idempotencyKey = op.clientRef;
    } else {
      if (!payload.clientRef) payload.clientRef = op.clientRef;
    }
  }

  return payload;
}

async function cekKesehatanBackend(): Promise<SyncHealth> {
  const token =
    typeof localStorage !== "undefined"
      ? localStorage.getItem("kasirku_token")
      : null;
  if (!token) return "OFFLINE";

  try {
    const apiBase = import.meta.env.VITE_API_URL || "/api";
    const res = await fetch(`${apiBase}/sync/health`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.status === 401) return "UNAUTHORIZED";
    if (res.ok) return "ONLINE";
    return "OFFLINE";
  } catch {
    return "OFFLINE";
  }
}

export async function startSyncEngine(
  options: { forceRetry?: boolean } = {}
): Promise<SyncResult> {
  if (isSyncing) return { processed: 0, failed: 0, conflicts: 0, health: "ONLINE" };
  setSyncing(true);

  try {
    const health = await cekKesehatanBackend();
    if (health !== "ONLINE") {
      return {
        processed: 0,
        failed: 0,
        conflicts: 0,
        health,
        lastError:
          health === "UNAUTHORIZED"
            ? "Sesi berakhir. Silakan masuk kembali untuk menyinkronkan data."
            : undefined,
      };
    }

    const [pending, failed] = await Promise.all([
      offlineDb.operations.where("status").equals("pending").toArray(),
      offlineDb.operations.where("status").equals("failed").toArray(),
    ]);

    const now = Date.now();
    const eligibleFailed = options.forceRetry
      ? failed
      : failed.filter(
          (op) =>
            op.nextRetryAt !== CONFLICT_RETRY_BLOCKED &&
            (!op.nextRetryAt || op.nextRetryAt <= now)
        );

    const antrean = pending
      .concat(eligibleFailed)
      .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));

    let processed = 0;
    let failedCount = 0;
    let conflictCount = 0;
    let finalHealth: SyncHealth = health;
    let lastError: string | undefined;

    for (const op of antrean) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        finalHealth = "OFFLINE";
        break;
      }
      if (op.id === undefined) continue;

      await offlineDb.operations.update(op.id, { status: "syncing" });
      notifyQueueChanged();

      try {
        const endpoint = endpointForOperation(op);
        const body = buildPayload(op);
        const res = await apiFetch<{ id?: string }>(endpoint, {
          method: "POST",
          headers: {
            "Idempotency-Key": op.clientRef || "",
          },
          body: JSON.stringify(body),
        });

        await (offlineDb.operations.update as (id: number, changes: Record<string, unknown>) => Promise<number>)(
          op.id,
          {
            status: "synced",
            lastError: undefined,
            nextRetryAt: undefined,
          }
        );
        await updateLocalTransactionStatus(
          op.clientRef,
          "synced",
          typeof res?.id === "string" ? res.id : undefined
        );
        processed += 1;
      } catch (err) {
        const attempts = (op.attempts ?? 0) + 1;
        const errorMsg =
          err instanceof Error ? err.message : "Gagal mengirim data ke server";
        lastError = errorMsg;

        if (isUnauthorizedError(err)) {
          await offlineDb.operations.update(op.id, {
            status: "pending",
            lastError: "Sesi berakhir. Silakan masuk kembali.",
          });
          finalHealth = "UNAUTHORIZED";
          break;
        }

        const isConflict = isConflictError(err);
        if (isConflict) conflictCount += 1;
        failedCount += 1;

        await offlineDb.operations.update(op.id, {
          status: "failed",
          attempts,
          lastError: isConflict ? `Konflik: ${errorMsg}` : errorMsg,
          nextRetryAt: isConflict
            ? CONFLICT_RETRY_BLOCKED
            : Date.now() + backoffFor(attempts),
        });
        await updateLocalTransactionStatus(
          op.clientRef,
          "failed",
          undefined,
          isConflict ? "CONFLICT" : "NETWORK",
          errorMsg
        );
      }
      notifyQueueChanged();
    }

    await updateSyncMetadata({ version: 1 });
    notifyQueueChanged();

    return {
      processed,
      failed: failedCount,
      conflicts: conflictCount,
      health: finalHealth,
      lastError,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Kesalahan sinkronisasi";
    console.error("Kritik sinkron engine:", err);
    try {
      await updateSyncMetadata({ version: 0 });
    } catch {
      // Abaikan bila penyimpanan lokal tidak tersedia.
    }
    return {
      processed: 0,
      failed: 0,
      conflicts: 0,
      health: "ERROR",
      lastError: msg,
    };
  } finally {
    setSyncing(false);
  }
}

export async function retryOperation(id: number): Promise<SyncResult> {
  await offlineDb.operations.update(id, {
    status: "pending",
    nextRetryAt: undefined,
  });
  notifyQueueChanged();
  return startSyncEngine({ forceRetry: true });
}

export function triggerSyncOnOnline() {
  if (typeof navigator !== "undefined" && navigator.onLine) {
    void startSyncEngine();
  }
}

export function syncOnVisibilityChange() {
  if (document.visibilityState === "visible") {
    void startSyncEngine();
  }
}

export interface ForceSyncResult {
  localProcessed: number;
  serverProcessed: number;
}

export async function forceSync(
  options: { hanyaLocal?: boolean }
): Promise<ForceSyncResult> {
  if (options.hanyaLocal) {
    const localTxList = await offlineDb.localTransactions
      .where("syncStatus")
      .equals("pending")
      .toArray();
    let processed = 0;
    for (const tx of localTxList) {
      if (tx.id !== undefined) {
        await offlineDb.localTransactions.update(tx.id, {
          syncStatus: "syncing",
        });
        processed += 1;
      }
    }
    return { localProcessed: processed, serverProcessed: 0 };
  }

  const result = await startSyncEngine({ forceRetry: true });
  return { localProcessed: result.processed, serverProcessed: 0 };
}
