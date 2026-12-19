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

export interface ProdukUpdatedEvent {
  id?: string;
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

/** Beri tahu semua klien bahwa data produk/harga/stok berubah. */
export function emitProdukUpdated(payload: ProdukUpdatedEvent = {}) {
  bus.emit("produk.updated", payload);
}

export function onProdukUpdated(
  listener: (event: ProdukUpdatedEvent) => void
): () => void {
  bus.on("produk.updated", listener);
  return () => bus.off("produk.updated", listener);
}
