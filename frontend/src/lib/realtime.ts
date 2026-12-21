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

export interface ProdukUpdatedEvent {
  id?: string;
}

/**
 * Fallback polling ringan untuk deployment serverless (multi-instance)
 * agar halaman tetap ter-update otomatis saat tab aktif tanpa refresh manual.
 */
const FALLBACK_POLL_MS = 30_000;

function attachVisibilityRefresh(onRefresh: () => void): () => void {
  const onVisible = () => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      onRefresh();
    }
  };
  document.addEventListener("visibilitychange", onVisible);
  const timer = window.setInterval(() => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      onRefresh();
    }
  }, FALLBACK_POLL_MS);

  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(timer);
  };
}

/**
 * Berlangganan event `transaksi.updated` lewat SSE backend + refresh otomatis
 * saat tab kembali aktif. EventSource otomatis reconnect setelah server menutup stream.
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
  const stopRefresh = attachVisibilityRefresh(() =>
    onEvent({ id: "", status: "", metode: "", totalBayar: 0 })
  );

  return () => {
    stopRefresh();
    es.removeEventListener("transaksi.updated", handler as EventListener);
    es.close();
  };
}

export function subscribeProduk(
  onEvent: (event: ProdukUpdatedEvent) => void
): (() => void) | null {
  if (typeof EventSource === "undefined") return null;
  const token = localStorage.getItem("kasirku_token");
  if (!token) return null;

  const base = import.meta.env.VITE_API_URL || "/api";
  const es = new EventSource(
    `${base}/realtime/produk/stream?token=${encodeURIComponent(token)}`
  );

  const handler = (event: MessageEvent) => {
    try {
      onEvent(JSON.parse(event.data) as ProdukUpdatedEvent);
    } catch {
      onEvent({});
    }
  };

  es.addEventListener("produk.updated", handler as EventListener);
  const stopRefresh = attachVisibilityRefresh(() => onEvent({}));

  return () => {
    stopRefresh();
    es.removeEventListener("produk.updated", handler as EventListener);
    es.close();
  };
}
