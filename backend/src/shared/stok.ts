import type { Prisma, TipeMutasiStok, TipePergerakanStok } from "@prisma/client";
import { AppError, NotFoundError } from "./errors.js";

export interface UbahStokInput {
  produkId: string;
  tipe: TipeMutasiStok;
  /** Bertanda: positif menambah stok, negatif mengurangi (satuan dasar). */
  qtyDasar: number;
  referensiTipe?: string | null;
  referensiId?: string | null;
  keterangan?: string | null;
  createdAt?: Date;
  /** Bila true, tipe PENJUALAN juga tidak boleh membuat stok negatif. */
  blokirStokKurang?: boolean;
}

export interface HasilUbahStok {
  produkId: string;
  nama: string;
  stokSebelum: number;
  stokSesudah: number;
  stokMin: number;
}

/** Padanan tipe mutasi baru ke tabel pergerakan lama (kompatibilitas laporan). */
const PERGERAKAN_LAMA: Record<TipeMutasiStok, TipePergerakanStok> = {
  AWAL: "MASUK",
  MASUK: "MASUK",
  KELUAR: "KELUAR",
  OPNAME: "PENYESUAIAN",
  PENJUALAN: "KELUAR",
  PEMBATALAN: "RETUR",
};

/**
 * Satu-satunya jalur perubahan `Produk.stok`. Wajib dipanggil di dalam
 * `prisma.$transaction`. Menulis kartu stok (`MutasiStok`) dan mencerminkan
 * ke `PergerakanStok` lama agar laporan yang sudah ada tetap berjalan.
 */
export async function ubahStok(
  tx: Prisma.TransactionClient,
  input: UbahStokInput
): Promise<HasilUbahStok> {
  const qtyDasar = Math.trunc(input.qtyDasar);
  if (!Number.isFinite(qtyDasar)) {
    throw new AppError("Jumlah stok tidak valid.", 400, "QTY_TIDAK_VALID");
  }

  const produk = await tx.produk.findUnique({
    where: { id: input.produkId },
    select: { id: true, nama: true, stok: true, stokMin: true, dihapus: true },
  });
  if (!produk || produk.dihapus) {
    throw new NotFoundError("Produk tidak ditemukan");
  }

  const bolehNegatif = input.tipe === "PENJUALAN" && !input.blokirStokKurang;
  if (qtyDasar < 0 && !bolehNegatif && produk.stok + qtyDasar < 0) {
    throw new AppError(
      `Stok ${produk.nama} tidak mencukupi (tersedia ${produk.stok})`,
      422,
      "OUT_OF_STOCK"
    );
  }

  const updated = await tx.produk.update({
    where: { id: produk.id },
    data: { stok: { increment: qtyDasar } },
    select: { stok: true },
  });
  const stokSesudah = updated.stok;
  const stokSebelum = stokSesudah - qtyDasar;

  if (stokSebelum < 0 && stokSesudah < 0 && !bolehNegatif) {
    throw new AppError(`Stok ${produk.nama} tidak mencukupi`, 422, "OUT_OF_STOCK");
  }

  if (qtyDasar !== 0) {
    await tx.mutasiStok.create({
      data: {
        produkId: produk.id,
        tipe: input.tipe,
        qtyDasar,
        stokSesudah,
        referensiTipe: input.referensiTipe ?? null,
        referensiId: input.referensiId ?? null,
        keterangan: input.keterangan ?? null,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      },
    });

    await tx.pergerakanStok.create({
      data: {
        produkId: produk.id,
        tipe: PERGERAKAN_LAMA[input.tipe],
        jumlah: qtyDasar,
        referensiId: input.referensiId ?? null,
        keterangan: input.keterangan ?? null,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      },
    });
  }

  // Notifikasi saat penjualan membuat stok menyentuh/menembus batas minimum.
  if (input.tipe === "PENJUALAN" || input.tipe === "KELUAR") {
    const ambang = Math.max(produk.stokMin, 0);
    const sebelumnyaAman = produk.stok > ambang && produk.stok > 0;
    const sekarangRendah = stokSesudah <= ambang || stokSesudah <= 0;
    if (sebelumnyaAman && sekarangRendah) {
      const habis = stokSesudah <= 0;
      const penerima = await tx.user.findMany({
        where: { status: "ACTIVE", aktif: true, role: { in: ["OWNER", "ADMIN"] } },
        select: { id: true },
      });
      if (penerima.length > 0) {
        await tx.notification.createMany({
          data: penerima.map((u) => ({
            userId: u.id,
            type: habis ? "stok_habis" : "stok_menipis",
            message: habis
              ? `Stok ${produk.nama} habis.`
              : `Stok ${produk.nama} menipis (sisa ${stokSesudah}).`,
          })),
        });
      }
    }
  }

  return {
    produkId: produk.id,
    nama: produk.nama,
    stokSebelum,
    stokSesudah,
    stokMin: produk.stokMin,
  };
}

export type StatusStok = "HABIS" | "MENIPIS" | "AMAN";

export function statusStok(stok: number, stokMin: number): StatusStok {
  if (stok <= 0) return "HABIS";
  if (stok <= stokMin) return "MENIPIS";
  return "AMAN";
}
