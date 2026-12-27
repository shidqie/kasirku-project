import { Prisma } from "@prisma/client";
import { AppError } from "../../shared/errors.js";

export interface SatuanJualInput {
  id?: string;
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
  barcode?: string | null;
  isDasar?: boolean;
  aktif?: boolean;
  urutan?: number;
}

export interface NormalizedSatuan {
  id?: string;
  nama: string;
  faktorKonversi: number;
  hargaJual: number;
  barcode: string | null;
  isDasar: boolean;
  aktif: boolean;
  urutan: number;
}

/** Satuan dasar bawaan untuk produk yang belum punya baris satuan jual. */
export function isDasarFallback(produk: {
  satuan: string;
  hargaJual: number;
  barcode?: string | null;
}) {
  return {
    nama: produk.satuan || "pcs",
    faktorKonversi: 1,
    hargaJual: produk.hargaJual,
    barcode: produk.barcode ?? null,
    isDasar: true,
    aktif: true,
    urutan: 0,
  };
}

/**
 * Rapikan daftar satuan jual dari payload: tepat satu satuan dasar ber-isi 1,
 * nama unik, isi dasar dan harga valid.
 */
export function normalisasiSatuanJual(input: SatuanJualInput[]): NormalizedSatuan[] {
  if (input.length === 0) {
    throw new AppError("Minimal satu satuan jual wajib diisi.", 400, "SATUAN_KOSONG");
  }

  let baseIndex = input.findIndex((s) => s.isDasar);
  if (baseIndex < 0) baseIndex = 0;

  const namaTerpakai = new Set<string>();

  const rows = input.map((raw, index) => {
    const nama = raw.nama.trim();
    if (!nama) {
      throw new AppError("Nama satuan jual wajib diisi.", 400, "SATUAN_TIDAK_VALID");
    }
    const key = nama.toLowerCase();
    if (namaTerpakai.has(key)) {
      throw new AppError(`Satuan "${nama}" terisi lebih dari sekali.`, 400, "SATUAN_GANDA");
    }
    namaTerpakai.add(key);

    const isBase = index === baseIndex;
    const faktorKonversi = isBase ? 1 : Math.max(1, Math.round(raw.faktorKonversi || 1));
    if (raw.hargaJual <= 0) {
      throw new AppError(`Harga jual satuan "${nama}" harus lebih dari Rp 0.`, 400, "HARGA_TIDAK_VALID");
    }

    const barcode = raw.barcode?.trim() || null;

    return {
      ...(raw.id ? { id: raw.id } : {}),
      nama,
      faktorKonversi,
      hargaJual: raw.hargaJual,
      barcode,
      isDasar: isBase,
      aktif: raw.aktif ?? true,
      urutan: raw.urutan ?? index,
    };
  });

  return rows;
}

/** Barcode tidak boleh bentrok dengan produk lain maupun satuan produk lain. */
export async function pastikanBarcodeUnik(
  tx: Prisma.TransactionClient,
  codes: (string | null | undefined)[],
  opts: { produkId?: string; ignoreProdukIds?: string[] } = {}
) {
  const terisi = codes.map((c) => c?.trim()).filter((c): c is string => Boolean(c));
  const duplikat = terisi.find((c, i) => terisi.indexOf(c) !== i);
  if (duplikat) {
    throw new AppError(`Barcode ${duplikat} dipakai lebih dari sekali.`, 409, "BARCODE_DUPLIKAT");
  }
  const unik = Array.from(new Set(terisi));
  if (unik.length === 0) return;

  const produkLain = await tx.produk.findFirst({
    where: {
      barcode: { in: unik },
      ...(opts.produkId ? { id: { not: opts.produkId } } : {}),
    },
    select: { barcode: true },
  });
  if (produkLain) {
    throw new AppError(`Barcode ${produkLain.barcode} sudah dipakai produk lain.`, 409, "BARCODE_DUPLIKAT");
  }

  const satuanLain = await tx.produkSatuan.findFirst({
    where: {
      barcode: { in: unik },
      ...(opts.produkId ? { produkId: { not: opts.produkId } } : {}),
      ...(opts.ignoreProdukIds?.length ? { produkId: { notIn: opts.ignoreProdukIds } } : {}),
    },
    select: { barcode: true },
  });
  if (satuanLain) {
    throw new AppError(`Barcode ${satuanLain.barcode} sudah dipakai produk lain.`, 409, "BARCODE_DUPLIKAT");
  }
}

/** Samakan baris satuan jual produk dengan daftar yang dikirim. */
export async function simpanSatuanJual(
  tx: Prisma.TransactionClient,
  produkId: string,
  rows: NormalizedSatuan[]
) {
  const existing = await tx.produkSatuan.findMany({ where: { produkId } });
  const existingIds = new Set(existing.map((e) => e.id));
  for (const row of rows) {
    if (row.id && !existingIds.has(row.id)) {
      throw new AppError("Satuan jual tidak ditemukan pada produk ini.", 404, "SATUAN_TIDAK_DITEMUKAN");
    }
  }

  // Lepas barcode lama dulu agar penukaran barcode antar baris tidak bentrok unik.
  await tx.produkSatuan.updateMany({ where: { produkId }, data: { barcode: null } });

  const keepIds = rows.flatMap((r) => (r.id ? [r.id] : []));
  const removedIds = existing
    .map((e) => e.id)
    .filter((id) => !keepIds.includes(id));
  const namaNonaktif = new Set<string>();
  if (removedIds.length > 0) {
    // Satuan yang sudah dipakai transaksi/kasbon tidak dihapus agar riwayat
    // tetap memiliki rujukan; cukup dinonaktifkan.
    const [dipakaiTransaksi, dipakaiKasbon] = await Promise.all([
      tx.transaksiItem.findMany({
        where: { satuanJualId: { in: removedIds } },
        select: { satuanJualId: true },
      }),
      tx.piutangItem.findMany({
        where: { satuanJualId: { in: removedIds } },
        select: { satuanJualId: true },
      }),
    ]);
    const terpakai = new Set(
      [...dipakaiTransaksi, ...dipakaiKasbon]
        .map((r) => r.satuanJualId)
        .filter((id): id is string => Boolean(id))
    );
    const hapusIds = removedIds.filter((id) => !terpakai.has(id));
    const nonaktifIds = removedIds.filter((id) => terpakai.has(id));
    if (nonaktifIds.length > 0) {
      for (const e of existing) {
        if (nonaktifIds.includes(e.id)) namaNonaktif.add(e.nama.toLowerCase());
      }
      await tx.produkSatuan.updateMany({
        where: { produkId, id: { in: nonaktifIds } },
        data: { aktif: false, isDasar: false },
      });
    }
    if (hapusIds.length > 0) {
      await tx.produkSatuan.deleteMany({
        where: { produkId, id: { in: hapusIds } },
      });
    }
  }

  // Lepas nama lama dulu agar penukaran/pergantian nama satuan tidak bentrok unik.
  for (const id of keepIds) {
    await tx.produkSatuan.update({
      where: { id },
      data: { nama: `__tmp_${id}` },
    });
  }

  for (const row of rows) {
    if (!row.id && namaNonaktif.has(row.nama.toLowerCase())) {
      throw new AppError(`Satuan "${row.nama}" sudah ada untuk produk ini.`, 409, "SATUAN_GANDA");
    }
    const data = {
      nama: row.nama,
      faktorKonversi: row.faktorKonversi,
      hargaJual: row.hargaJual,
      barcode: row.barcode,
      isDasar: row.isDasar,
      aktif: row.aktif,
      urutan: row.urutan,
    };
    if (row.id) {
      await tx.produkSatuan.update({ where: { id: row.id }, data });
    } else {
      await tx.produkSatuan.create({ data: { ...data, produkId } });
    }
  }
}
