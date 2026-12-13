import { apiFetch } from "@/lib/api-client";
import { offlineDb } from "./db";
import { useOnlineStatus } from "./useOnlineStatus";
import { useToast } from "@/hooks/useToast";

/**
 * Submit a write operation ke server dengan offline-first approach.
 * 1. Simpan ke outbox (Dexie) dulu dengan status 'pending'
 * 2. Jika online, langsung kirim ke server
 * 3. Jika offline, simpan saja - data akan aman
 * 
 * Returns { queued: true } jika offline, atau { sent: true } jika berhasil dikirim.
 */
export async function submitWrite({
  url,
  method,
  body,
  idempotencyKey,
}: {
  url: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  idempotencyKey?: string;
}) {
  const online = useOnlineStatus();
  const toast = useToast();
  const clientRef = idempotencyKey || `OFFLINE-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // 1. Simpan ke outbox dulu - data akan aman walau koneksi putus
  await offlineDb.operations.add({
    clientRef,
    type: "OTHER",
    payload: body || {},
    createdAt: new Date().toISOString(),
    status: "pending",
    attempts: 0,
  });

  // Jika offline, tandai dan kembalikan - server akan dikerjakan nanti
  if (!online) {
    toast.info("Offline: Transaksi disimpan ke antrean sinkronisasi");
    return { queued: true };
  }

  // 2. Jika online, cek koneksi nyata ke server dulu
  try {
    const ping = await apiFetch<{ ok: boolean }>("/sync/ping", {
      method: "GET",
    });

    if (!ping.ok) {
      toast.error("Tidak bisa terhubung ke server. Coba lagi nanti.");
      return { queued: true, connectionIssue: true };
    }
  } catch (err) {
    toast.error("Tidak bisa terhubung ke server. Coba lagi nanti.");
    return { queued: true, connectionIssue: true };
  }

  // 3. Kirim ke server dengan Idempotency-Key header
  try {
    const formBody = body ? JSON.stringify(body) : undefined;
    
    await apiFetch(url, {
      method: method,
      headers: {
        "Idempotency-Key": clientRef,
        "Content-Type": "application/json",
        ...(body && { "X-Occurred-At": new Date().toISOString() }),
      },
      body: formBody,
    });

    // 4. Jika berhasil, tandai di outbox sebagai synced
    // Cari item berdasarkan clientRef dan update statusnya
    const ops = await offlineDb.operations.where("clientRef").equals(clientRef).limit(1).toArray();
    if (ops.length > 0) {
      const op = ops[0];
      await offlineDb.operations.update(op.id, {
        status: "synced",
        attempts: op.attempts + 1,
      });
    }

    toast.success("Transaksi berhasil disimpan");
    return { sent: true, queued: false };
  } catch (err: any) {
    // 5. Jika gagal, tandai sebagai failed dan increment attempts
    const ops = await offlineDb.operations.where("clientRef").equals(clientRef).limit(1).toArray();
    if (ops.length > 0) {
      const op = ops[0];
      await offlineDb.operations.update(op.id, {
        status: "failed",
        attempts: op.attempts + 1,
        lastError: err.message || "Unknown error",
      });
    }

    toast.error(`Gagal menyinkronkan: ${err.message || "Unknown error"}`);
    return { queued: true, failed: true };
  }
}
