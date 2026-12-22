import { Prisma } from "@prisma/client";
import { ubahStok } from "../../shared/stok.js";

export interface StokMovementOptions {
  referensiId?: string | null;
  referensiTipe?: string | null;
  keterangan?: string | null;
  createdAt?: Date;
}

export interface ItemStok {
  produkId: string | null;
  namaProduk: string;
  qty: number;
  qtyDasar?: number | null;
}

export interface PeringatanStok {
  produkId: string;
  nama: string;
  stokSesudah: number;
}

/** Jumlah stok satuan dasar yang terpakai oleh satu baris transaksi. */
export function stokDasarItem(item: {
  qty: number;
  qtyDasar?: number | null;
}) {
  return item.qtyDasar ?? item.qty;
}

function agregatKebutuhan(items: readonly ItemStok[]) {
  const map = new Map<string, { need: number; nama: string }>();
  for (const item of items) {
    if (!item.produkId) continue;
    const need = stokDasarItem(item);
    const prev = map.get(item.produkId);
    map.set(item.produkId, {
      need: (prev?.need ?? 0) + need,
      nama: prev?.nama ?? item.namaProduk,
    });
  }
  return map;
}

async function blokirStokKurang(tx: Prisma.TransactionClient) {
  const cfg = await tx.pengaturanToko.findUnique({
    where: { id: "default" },
    select: { blokirStokKurang: true },
  });
  return cfg?.blokirStokKurang ?? false;
}

/**
 * Kurangi stok satuan dasar lewat `ubahStok` (tipe PENJUALAN).
 * Default stok boleh menjadi negatif dan hanya mengembalikan peringatan;
 * bila pengaturan toko `blokirStokKurang` aktif, penjualan ditolak.
 */
export async function kurangiStok(
  tx: Prisma.TransactionClient,
  items: readonly ItemStok[],
  opts: StokMovementOptions = {}
): Promise<PeringatanStok[]> {
  const blokir = await blokirStokKurang(tx);
  const peringatan: PeringatanStok[] = [];
  for (const [produkId, { need, nama }] of agregatKebutuhan(items)) {
    if (need <= 0) continue;
    const hasil = await ubahStok(tx, {
      produkId,
      tipe: "PENJUALAN",
      qtyDasar: -need,
      referensiTipe: opts.referensiTipe ?? "Transaksi",
      referensiId: opts.referensiId,
      keterangan: opts.keterangan ?? `Penjualan ${nama}`,
      createdAt: opts.createdAt,
      blokirStokKurang: blokir,
    });
    if (hasil.stokSesudah < 0) {
      peringatan.push({ produkId, nama, stokSesudah: hasil.stokSesudah });
    }
  }
  return peringatan;
}

/** Kembalikan stok satuan dasar (pembatalan/refund) lewat `ubahStok`. */
export async function kembalikanStok(
  tx: Prisma.TransactionClient,
  items: readonly ItemStok[],
  opts: StokMovementOptions = {}
) {
  for (const [produkId, { need, nama }] of agregatKebutuhan(items)) {
    if (need <= 0) continue;
    await ubahStok(tx, {
      produkId,
      tipe: "PEMBATALAN",
      qtyDasar: need,
      referensiTipe: opts.referensiTipe ?? "Transaksi",
      referensiId: opts.referensiId,
      keterangan: opts.keterangan ?? `Pembatalan ${nama}`,
      createdAt: opts.createdAt,
    });
  }
}
