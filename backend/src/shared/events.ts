import { EventEmitter } from "node:events";

/**
 * Event bus in-process untuk notifikasi realtime status transaksi.
 *
 * Catatan: bus ini hidup di satu instance proses. Untuk deployment multi-instance,
 * ganti dengan pub/sub eksternal (mis. Redis) tanpa mengubah kontrak event.
 */
export interface TransaksiUpdatedEvent {
  id: string;
  kode?: string;
  status: string;
  metode: string;
  totalBayar: number;
  perluVerifikasi?: boolean;
}

const bus = new EventEmitter();
bus.setMaxListeners(10_000);

export function emitTransaksiUpdated(payload: TransaksiUpdatedEvent) {
  bus.emit("transaksi.updated", payload);
}

export function onTransaksiUpdated(
  listener: (event: TransaksiUpdatedEvent) => void
): () => void {
  bus.on("transaksi.updated", listener);
  return () => bus.off("transaksi.updated", listener);
}
