import { apiFetch } from "@/lib/api-client";
import { offlineDb } from "./db";
import { useToast } from "@/hooks/useToast";
import { submitWrite } from "./submitWrite";

let isSyncing = false;

/**
 * Mulai proses sinkronisasi antrean.
 * Dipanggil ketika:
 * - Aplikasi dibuka
 * - Koneksi kembali (online event)
 * - Tab kembali visible
 * - Setiap 30 detik jika ada item pending
 */
export async function startSyncEngine() {
  // Jika sudah sinkron, jangan mulai lagi
  if (isSyncing) return;

  isSyncing = true;
  const toast = useToast();

  try {
    // Ambil item pending dari outbox FIFO
    const pending = await offlineDb.operations
      .where("status")
      .equals("pending")
      .toArray();

    if (pending.length === 0) {
      isSyncing = false;
      return { processed: 0 };
    }

    // Process each item sequentially (FIFO)
    for (const op of pending) {
      if (typeof window !== "undefined" && navigator.onLine !== true) break;

      try {
        // Kirim ke server menggunakan submitWrite
        const result = await submitWrite({
          url: "/api/transaksi",
          method: "POST",
          body: op.payload,
          idempotencyKey: op.clientRef,
        });

        if (result.sent) {
          // Menghapus item yang berhasil dari outbox
          await offlineDb.operations.delete(op.id);
        }
      } catch (err) {
        console.error("Sync error:", err);
        // Item akan tetap "pending" dan akan di-retry di putaran berikutnya
      }
    }

    return { processed: pending.length };
  } finally {
    isSyncing = false;
  }
}

/**
 * Pemicu sinkronisasi saat online.
 * Dipanggil dari useOnlineStatus event handler.
 */
export function triggerSyncOnOnline() {
  if (typeof window !== "undefined") {
    startSyncEngine().catch(console.error);
  }
}

/**
 * Sinkronisasi ketika tab muncul kembali (visibility change)
 */
export function syncOnVisibilityChange() {
  if (document.visibilityState === "visible") {
    startSyncEngine().catch(console.error);
  }
}
