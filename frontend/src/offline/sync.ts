import { apiFetch } from "@/lib/api-client";
import { offlineDb } from "./db";
import { enqueueOfflineOperation } from "./queue";

let isSyncing = false;

const RETRY_BASE_MS = 60_000;
const RETRY_MAX_MS = 30 * 60_000;

function backoffFor(attempts: number): number {
  return Math.min(RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1), RETRY_MAX_MS);
}

async function cekKesehatanBackend(): Promise<"ONLINE" | "OFFLINE" | "ERROR"> {
  try {
    const res = await fetch(`${import.meta.env.VITE_API_URL || "/api"}/sync/health`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("kasirku_token")}`,
      },
    });
    if (res.ok) return "ONLINE";
    return "OFFLINE";
  } catch {
    return "OFFLINE";
  }
}

async function bootstrapData(): Promise<void> {
  try {
    const apiBase = import.meta.env.VITE_API_URL || "/api";
    const token = localStorage.getItem("kasirku_token");
    try {
      await fetch(`${apiBase}/sync/bootstrap`, {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {}
  } catch {}
}

async function endpointForOperation(op: { type: string; payload: Record<string, unknown> }): Promise<string> {
  if (op.type === "BAYAR_PIUTANG") {
    return `/piutang/${String(op.payload.pelangganId ?? "")}/bayar`;
  }
  return "/transaksi";
}

export async function startSyncEngine(): Promise<{ processed: number; health: "ONLINE" | "OFFLINE" | "ERROR" }> {
  if (isSyncing) return { processed: 0, health: "ONLINE" };
  isSyncing = true;

  try {
    const health = await cekKesehatanBackend();
    if (health === "ONLINE") {
      await bootstrapData();
    }

    // Ambil antrean operasi dari DB
    const antrean: any[] = await offlineDb.operations.where("status").equals("pending").toArray();

    let processed = 0;
    for (const op of antrean) {
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      if (op.id === undefined) continue;

      await offlineDb.operations.update(op.id, { status: "syncing" } as const);

      const payload: Record<string, unknown> = { ...op.payload };
      if (op.type === "TRANSAKSI") {
        if (!payload.clientRef && op.clientRef) {
          payload.clientRef = op.clientRef;
        }
        if (!payload.idempotencyKey && op.clientRef) {
          payload.idempotencyKey = op.clientRef;
        }
      }

      try {
        const endpoint = op.type === "BAYAR_PIUTANG" ? `/piutang/${String(op.payload.pelangganId ?? "")}/bayar` : "/transaksi";
        await apiFetch(endpoint, {
          method: "POST",
          headers: {
            "Idempotency-Key": op.clientRef || "",
            "Content-Type": "application/json",
            ...(localStorage.getItem("kasirku_token")
              ? { Authorization: `Bearer ${localStorage.getItem("kasirku_token")}` }
              : {}),
          },
          body: JSON.stringify(payload),
        });

        await (offlineDb.operations.update as any)(op.id, { status: "synced" as any });
        processed += 1;
      } catch (err) {
        const attempts = (op.attempts ?? 0) + 1;
        const errorMsg = err instanceof Error ? err.message : "Gagal mengirim";
        await (offlineDb.operations.update as any)(op.id, {
          status: "failed" as any,
          attempts,
          lastError: errorMsg,
          nextRetryAt: Date.now() + backoffFor(attempts),
        });
      }
    }

    await offlineDb.syncMetadata.add({
      lastSync: new Date().toISOString(),
      version: 1,
      deviceId: navigator.userAgent ?? "unknown",
    });

    return { processed, health };
  } catch (err) {
    console.error("Kritik sinkron engine:", err);
    await offlineDb.syncMetadata.add({
      lastSync: new Date().toISOString(),
      version: 0,
      deviceId: navigator.userAgent ?? "unknown",
    });
    return { processed: 0, health: "ERROR" as const };
  } finally {
    isSyncing = false;
  }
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
    const localTxList: any[] = await offlineDb.localTransactions.where("syncStatus").equals("pending").toArray();
    let processed = 0;
    for (const tx of localTxList) {
      await offlineDb.localTransactions.update(tx.id, { syncStatus: "syncing" });
      processed += 1;
    }
    return { localProcessed: processed, serverProcessed: 0 };
  }

  const result = await startSyncEngine();
  return { localProcessed: result.processed, serverProcessed: 0 };
}