import { createRealtimeClient } from "@neon/realtime/client";

const realtimeUrl = import.meta.env.VITE_NEON_REALTIME_URL;

export const realtimeClient = realtimeUrl
  ? createRealtimeClient({ url: realtimeUrl })
  : null;

export interface TransaksiUpdatedEvent {
  id: string;
  kode?: string;
  status: string;
  metode: string;
  totalBayar: number;
  perluVerifikasi?: boolean;
}

/**
 * Berlangganan event `transaksi.updated` lewat SSE backend.
 * Mengembalikan fungsi unsubscribe, atau null bila EventSource tidak tersedia.
 * EventSource otomatis reconnect; pemanggil tetap disarankan menyiapkan polling.
 */
export function subscribeTransaksi(
  onEvent: (event: TransaksiUpdatedEvent) => void
): (() => void) | null {
  if (typeof EventSource === "undefined") return null;
  const token = localStorage.getItem("kasirku_token");
  if (!token) return null;

  const base = import.meta.env.VITE_API_URL || "/api";
  const es = new EventSource(
    `${base}/realtime/transaksi/stream?token=${encodeURIComponent(token)}`
  );

  const handler = (event: MessageEvent) => {
    try {
      onEvent(JSON.parse(event.data) as TransaksiUpdatedEvent);
    } catch {
      // abaikan payload rusak
    }
  };

  es.addEventListener("transaksi.updated", handler as EventListener);
  return () => {
    es.removeEventListener("transaksi.updated", handler as EventListener);
    es.close();
  };
}
