import { StatusPiutang } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { CreateKasbonInput, PayPiutangInput } from "./piutang.schema.js";
import { piutangRepository } from "./piutang.repository.js";
import { randomUUID } from "node:crypto";
import { catatAudit } from "../../shared/audit.js";
import { catatKas } from "../../shared/kas.js";
import { nomorHarian } from "../../shared/urutan.js";
import type { Tx } from "../../shared/tx.js";
import { kodeTanggal } from "../../shared/tanggal.js";
import {
  getPresignedObjectUrl,
  isObjectStorageConfigured,
  uploadObject,
  validateImageUpload,
} from "../../shared/storage.js";
import type { BuktiPembayaranInput } from "./piutang.schema.js";
import { kurangiStok, kembalikanStok } from "../transaksi/stok.js";

const MANUAL_KASBON_REF_PREFIX = "kasbon-manual:";
/** Transaksi Neon/Vercel dapat melewati default 5s saat menyimpan bon banyak item. */
const PIUTANG_TX_OPTS = { maxWait: 10_000, timeout: 25_000 };

/** Bon manual yang dibuat dari halaman Piutang punya transaksi riwayat bertanda khusus. */
export function isManualKasbonRef(clientRef: string | null | undefined): boolean {
  return Boolean(clientRef?.startsWith(MANUAL_KASBON_REF_PREFIX));
}

export function computePiutangStatus(total: number, terbayar: number): StatusPiutang {
  if (terbayar >= total) return StatusPiutang.LUNAS;
  if (terbayar > 0) return StatusPiutang.SEBAGIAN;
  return StatusPiutang.BELUM_LUNAS;
}

export function validatePiutangLimit(
  sisaAktif: number,
  tambahan: number,
  limitPiutang: number
): void {
  if (sisaAktif + tambahan > limitPiutang) {
    throw new AppError(
      `Total piutang (${sisaAktif + tambahan}) melebihi limit pelanggan (${limitPiutang})`,
      422,
      "PIUTANG_LIMIT_EXCEEDED"
    );
  }
}

export async function listPiutangSummary(search?: string, status?: StatusPiutang) {
  const rows = await piutangRepository.findAllSummary(search, status);

  const items = rows
    .map((p) => {
      const totalPiutang = p.piutang.reduce((acc, b) => acc + b.total, 0);
      const totalTerbayar = p.piutang.reduce((acc, b) => acc + b.terbayar, 0);
      const totalSisa = p.piutang.reduce((acc, b) => acc + b.sisa, 0);
      const jumlahBonAktif = p.piutang.filter((b) => b.status !== "LUNAS").length;
      return {
        pelangganId: p.id,
        nama: p.nama,
        telepon: p.telepon,
        limitPiutang: p.limitPiutang,
        totalPiutang,
        totalTerbayar,
        totalSisa,
        jumlahBonAktif,
      };
    })
    .filter((row) => row.totalPiutang > 0);

  const ringkasan = items.reduce(
    (acc, cur) => {
      acc.totalSisa += cur.totalSisa;
      acc.totalTerbayar += cur.totalTerbayar;
      acc.jumlahPelanggan += cur.totalSisa > 0 ? 1 : 0;
      return acc;
    },
    { totalSisa: 0, totalTerbayar: 0, jumlahPelanggan: 0 }
  );

  return { ringkasan, items };
}

/** Key storage disimpan di DB; URL presigned dibuat saat dibaca. */
async function signBuktiUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  if (/^https?:\/\//i.test(key)) return key;
  if (!isObjectStorageConfigured()) return null;
  try {
    return await getPresignedObjectUrl(key, 3600);
  } catch {
    return null;
  }
}

/** Semua bon kasbon lintas pelanggan untuk tab Riwayat Bon. */
export async function listRiwayatBon() {
  const bons = await prisma.piutang.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      kodeBon: true,
      total: true,
      terbayar: true,
      sisa: true,
      status: true,
      createdAt: true,
      diambilOleh: true,
      catatan: true,
      transaksiId: true,
      pelanggan: { select: { id: true, nama: true } },
      dibuatOleh: { select: { nama: true } },
      transaksi: { select: { clientRef: true, user: { select: { nama: true } } } },
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          namaItem: true,
          qty: true,
          satuan: true,
          harga: true,
          subtotal: true,
          terbayar: true,
          lunas: true,
          produk: { select: { satuan: true } },
        },
      },
    },
  });

  const bonIds = bons.map((bon) => bon.id);
  const logs = bonIds.length
    ? await prisma.auditLog.findMany({
        where: {
          entitas: "Piutang",
          entitasId: { in: bonIds },
          aksi: { in: ["BON_DIBUAT", "BON_DIEDIT", "BON_DIBATALKAN"] },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          entitasId: true,
          aksi: true,
          detail: true,
          createdAt: true,
          user: { select: { nama: true } },
        },
      })
    : [];

  const riwayat = new Map<string, {
    id: string;
    aksi: string;
    detail: unknown;
    createdAt: string;
    oleh: string | null;
  }[]>();
  for (const log of logs) {
    if (!log.entitasId) continue;
    const list = riwayat.get(log.entitasId) ?? [];
    list.push({
      id: log.id,
      aksi: log.aksi,
      detail: log.detail,
      createdAt: log.createdAt.toISOString(),
      oleh: log.user?.nama ?? null,
    });
    riwayat.set(log.entitasId, list);
  }

  return bons.map((bon) => {
    const manual = !bon.transaksiId || isManualKasbonRef(bon.transaksi?.clientRef);
    return {
      id: bon.id,
      kodeBon: bon.kodeBon,
      pelangganId: bon.pelanggan.id,
      pelangganNama: bon.pelanggan.nama,
      tanggal: bon.createdAt.toISOString(),
      total: bon.total,
      terbayar: bon.terbayar,
      sisa: bon.sisa,
      status: bon.status,
      diambilOleh: bon.diambilOleh,
      kasir: bon.dibuatOleh?.nama ?? bon.transaksi?.user?.nama ?? null,
      catatan: bon.catatan,
      manual,
      bisaEdit: manual && bon.terbayar === 0 && bon.status === "BELUM_LUNAS",
      items: bon.items.map((item) => ({
        id: item.id,
        nama: item.namaItem,
        qty: item.qty,
        satuan: item.satuan ?? item.produk?.satuan ?? "pcs",
        harga: item.harga,
        subtotal: item.subtotal,
        terbayar: item.terbayar,
        lunas: item.lunas,
      })),
      riwayat: riwayat.get(bon.id) ?? [],
    };
  });
}

export async function getPiutangDetail(pelangganId: string) {
  const pelanggan = await piutangRepository.findDetailByPelanggan(pelangganId);
  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }
  const totalSisa = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);

  const allPayments = await Promise.all(
    pelanggan.piutang.flatMap((bon) =>
      bon.pembayaran.map(async (p) => ({
        id: p.id,
        bonId: bon.id,
        kodeBon: bon.kodeBon,
        nomorPembayaran: p.nomorPembayaran,
        jumlah: p.jumlah,
        metode: p.metode,
        tanggal: p.dibayarPada ? p.dibayarPada.toISOString() : null,
        diterimaOleh: p.diterimaOleh.nama,
        uangDiterima: p.uangDiterima,
        kembalian: p.kembalian,
        buktiUrl: await signBuktiUrl(p.buktiUrl),
        catatan: p.catatan,
      }))
    )
  );

  // Bon dari checkout Kasir tidak punya dibuatOleh, jadi pakai kasir transaksinya.
  // diambilOleh (string) ikut terbawa lewat ...b.
  const bon = pelanggan.piutang.map(({ transaksi, pembayaran, dibuatOleh, ...b }) => ({
    ...b,
    dibuatOleh: dibuatOleh ?? transaksi?.user ?? null,
    manual: !b.transaksiId || isManualKasbonRef(transaksi?.clientRef),
  }));

  return {
    pelanggan: {
      id: pelanggan.id,
      nama: pelanggan.nama,
      telepon: pelanggan.telepon,
      alamat: pelanggan.alamat,
      limitPiutang: pelanggan.limitPiutang,
    },
    totalSisa,
    bon,
    pembayaranPiutang: allPayments,
  };
}

/** Semua pembayaran piutang lintas pelanggan untuk tab Riwayat Pembayaran. */
export async function listRiwayatPembayaran() {
  const rows = await prisma.pembayaranPiutang.findMany({
    orderBy: { dibayarPada: "desc" },
    include: {
      piutang: {
        select: {
          id: true,
          kodeBon: true,
          pelanggan: { select: { id: true, nama: true } },
        },
      },
      diterimaOleh: { select: { nama: true } },
    },
  });

  return Promise.all(
    rows.map(async (p) => ({
      id: p.id,
      pelangganId: p.piutang.pelanggan.id,
      pelangganNama: p.piutang.pelanggan.nama,
      bonId: p.piutang.id,
      kodeBon: p.piutang.kodeBon,
      nomorPembayaran: p.nomorPembayaran,
      jumlah: p.jumlah,
      metode: p.metode,
      tanggal: p.dibayarPada ? p.dibayarPada.toISOString() : null,
      diterimaOleh: p.diterimaOleh.nama,
      catatan: p.catatan,
      uangDiterima: p.uangDiterima,
      kembalian: p.kembalian,
      buktiUrl: await signBuktiUrl(p.buktiUrl),
    }))
  );
}

export async function generateKodeBon(tx: Tx): Promise<string> {
  const prefix = `BON-${kodeTanggal().slice(2)}-`;

  // Semua pembuat bon memakai kunci harian yang sama dalam transaksi.
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(hashtext(${prefix}))::text AS locked
  `;

  const daftar = await tx.piutang.findMany({
    where: { kodeBon: { startsWith: prefix } },
    select: { kodeBon: true },
  });

  const terakhir = daftar.reduce((max, bon) => {
    const suffix = bon.kodeBon.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) return max;
    return Math.max(max, Number(suffix));
  }, 0);

  return `${prefix}${String(terakhir + 1).padStart(4, "0")}`;
}

export async function createKasbon(input: CreateKasbonInput, userId: string) {
  const pelanggan = await prisma.pelanggan.findUnique({
    where: { id: input.pelangganId },
    include: { piutang: { where: { status: { not: "LUNAS" } } } },
  });
  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }

  const produkIds = Array.from(
    new Set(input.items.map((i) => i.produkId).filter((id): id is string => Boolean(id)))
  );

  return prisma.$transaction(async (tx) => {
    const kodeBon = await generateKodeBon(tx);
    const produkList = produkIds.length
      ? await tx.produk.findMany({
          where: { id: { in: produkIds }, aktif: true },
          include: {
            satuanJual: {
              where: { aktif: true },
              orderBy: [{ urutan: "asc" }, { createdAt: "asc" }],
            },
          },
        })
      : [];
    const produkMap = new Map(produkList.map((p) => [p.id, p]));

    const itemsPrepared = input.items.map((item) => {
      if (!item.produkId) {
        // Baris manual: satuan bebas, harga manual, stok tidak terpengaruh.
        return {
          produkId: null,
          namaItem: item.namaItem,
          qty: item.qty,
          harga: item.harga,
          subtotal: item.qty * item.harga,
          satuanJualId: null,
          satuan: item.satuan?.trim() || "pcs",
          faktorKonversi: 1,
          qtyDasar: item.qty,
        };
      }

      const produk = produkMap.get(item.produkId);
      if (!produk) {
        throw new AppError(
          `Produk ${item.namaItem} sudah dihapus atau tidak aktif`,
          422,
          "PRODUK_TIDAK_TERSEDIA"
        );
      }

      let satuan: (typeof produk.satuanJual)[number] | undefined;
      if (item.satuanJualId) {
        satuan = produk.satuanJual.find((s) => s.id === item.satuanJualId);
        if (!satuan) {
          throw new AppError(
            `Satuan tidak tersedia untuk produk ${produk.nama}`,
            422,
            "SATUAN_TIDAK_TERSEDIA"
          );
        }
      } else if (item.satuan?.trim()) {
        const dicari = item.satuan.trim().toLowerCase();
        satuan = produk.satuanJual.find((s) => s.nama.toLowerCase() === dicari);
        if (!satuan) {
          throw new AppError(
            `Satuan tidak tersedia untuk produk ${produk.nama}`,
            422,
            "SATUAN_TIDAK_TERSEDIA"
          );
        }
      } else {
        satuan = produk.satuanJual.find((s) => s.isDasar) ?? produk.satuanJual[0];
      }

      if (!satuan) {
        throw new AppError(
          `Satuan tidak tersedia untuk produk ${produk.nama}`,
          422,
          "SATUAN_TIDAK_TERSEDIA"
        );
      }

      const faktorKonversi = satuan.faktorKonversi;
      const qtyDasar = item.qty * faktorKonversi;
      // Harga katalog selalu dari server, bukan dari klien.
      const harga = satuan.hargaJual;
      return {
        produkId: produk.id,
        namaItem: item.namaItem || produk.nama,
        qty: item.qty,
        harga,
        subtotal: item.qty * harga,
        satuanJualId: satuan.id,
        satuan: satuan.nama,
        faktorKonversi,
        qtyDasar,
      };
    });

    const total = itemsPrepared.reduce((acc, i) => acc + i.subtotal, 0);
    const sisaAktif = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);
    validatePiutangLimit(sisaAktif, total, pelanggan.limitPiutang);

    const now = input.tanggal ? new Date(input.tanggal) : new Date();
    const transaksi = await tx.transaksi.create({
      data: {
        kode: `TRX-${Date.now()}-${randomUUID().slice(0, 4).toUpperCase()}`,
        userId,
        pelangganId: pelanggan.id,
        metodeBayar: "KASBON",
        paymentStatus: "PAID",
        paidAt: now,
        subtotal: total,
        diskon: 0,
        total,
        bayar: 0,
        kembalian: 0,
        catatan: input.catatan || null,
        clientRef: `${MANUAL_KASBON_REF_PREFIX}${randomUUID()}`,
        createdAt: now,
        items: {
          create: itemsPrepared.map((item) => ({
            produkId: item.produkId,
            namaProduk: item.namaItem,
            qty: item.qty,
            harga: item.harga,
            subtotal: item.subtotal,
            hargaBeli: item.produkId ? produkMap.get(item.produkId)?.hargaBeli ?? null : null,
            satuanJualId: item.satuanJualId,
            satuan: item.satuan,
            jumlahJual: item.qty,
            faktorKonversi: item.faktorKonversi,
            hargaSatuan: item.harga,
            qtyDasar: item.qtyDasar,
          })),
        },
      },
    });
    const created = await tx.piutang.create({
      data: {
        kodeBon,
        pelangganId: pelanggan.id,
        transaksiId: transaksi.id,
        total,
        terbayar: 0,
        sisa: total,
        status: StatusPiutang.BELUM_LUNAS,
        jatuhTempo: input.jatuhTempo ? new Date(input.jatuhTempo) : undefined,
        catatan: input.catatan,
        diambilOleh: input.diambilOleh || null,
        dibuatOlehId: userId,
        createdAt: now,
        items: { create: itemsPrepared },
      },
      include: { items: true },
    });

    const itemKatalog = itemsPrepared
      .filter(
        (i): i is (typeof itemsPrepared)[number] & { produkId: string } =>
          Boolean(i.produkId)
      )
      .map((i) => ({
        produkId: i.produkId,
        namaProduk: i.namaItem,
        qty: i.qty,
        qtyDasar: i.qtyDasar,
      }));
    if (itemKatalog.length > 0) {
      await kurangiStok(tx, itemKatalog, {
        referensiId: created.id,
        keterangan: `Kasbon ${kodeBon}`,
        createdAt: now,
      });
    }

    await catatAudit(tx, {
      userId,
      aksi: "BON_DIBUAT",
      entitas: "Piutang",
      entitasId: created.id,
      detail: {
        kodeBon,
        total,
        diambilOleh: input.diambilOleh || null,
        items: itemsPrepared.map((item) => ({
          namaItem: item.namaItem,
          qty: item.qty,
          harga: item.harga,
          subtotal: item.subtotal,
        })),
      },
    });

    return created;
  }, PIUTANG_TX_OPTS);
}

/** Uang diterima & kembalian hanya dicatat untuk pembayaran tunai. */
function hitungKembalian(input: PayPiutangInput, total: number): number | null {
  if (input.metode !== "TUNAI" || input.uangDiterima === undefined) return null;
  if (input.uangDiterima < total) {
    throw new AppError(
      `Uang diterima kurang dari total tagihan (${total})`,
      422,
      "CASH_NOT_ENOUGH"
    );
  }
  return input.uangDiterima - total;
}

export async function payPiutang(pelangganId: string, input: PayPiutangInput, userId: string) {
  const baseKey = input.idempotencyKey ?? randomUUID();

  // Bukti diunggah sekali per transaksi pembayaran, bukan sekali per bon.
  let buktiKey = input.buktiUrl;
  if (input.bukti) {
    const { buffer, ext, mime } = validateImageUpload(
      input.bukti.filename,
      input.bukti.contentType,
      input.bukti.base64
    );
    const key = `piutang/${pelangganId}/${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
    await uploadObject(key, buffer, mime);
    buktiKey = key;
  }

  return prisma.$transaction(async (tx) => {
    // Kunci semua piutang pelanggan ini: pembayaran paralel akan antre
    await tx.$queryRaw`SELECT "id" FROM "Piutang" WHERE "pelangganId" = ${pelangganId} FOR UPDATE`;

    // Idempotency: request yang sama dikirim ulang tidak tercatat dua kali
    const sudah = await tx.pembayaranPiutang.findMany({
      where: { idempotencyKey: { startsWith: `${baseKey}:` } },
    });
    if (sudah.length > 0) {
      return {
        mode: input.mode,
        totalDibayar: sudah.reduce((a, b) => a + b.jumlah, 0),
        duplikat: true,
      };
    }

    const bonList = await tx.piutang.findMany({
      where: { pelangganId, status: { not: StatusPiutang.LUNAS } },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    });

    if (bonList.length === 0) {
      throw new AppError("Tidak ada piutang aktif untuk pelanggan ini", 400, "NO_ACTIVE_PIUTANG");
    }

    let urut = 0;
    const catatBayar = async (
      bon: { id: string; kodeBon: string; sisa: number },
      jumlah: number,
      catatan: string,
      kembalian: number | null
    ) => {
      urut += 1;
      const p = await tx.pembayaranPiutang.create({
        data: {
          piutangId: bon.id,
          nomorPembayaran: await nomorHarian(tx, "BYR"),
          idempotencyKey: `${baseKey}:${urut}`,
          jumlah,
          uangDiterima: kembalian === null ? null : jumlah + kembalian,
          kembalian,
          metode: input.metode,
          nomorReferensi: input.nomorReferensi,
          buktiUrl: buktiKey,
          catatan,
          diterimaOlehId: userId,
        },
      });
      await catatKas(tx, {
        metode: input.metode,
        jumlah,
        sumber: "PEMBAYARAN_PIUTANG",
        referensiId: p.id,
        keterangan: `Bayar ${bon.kodeBon}`,
        userId,
      });
      await catatAudit(tx, {
        userId,
        aksi: "BAYAR_PIUTANG",
        entitas: "Piutang",
        entitasId: bon.id,
        detail: {
          nomorPembayaran: p.nomorPembayaran,
          jumlah,
          metode: input.metode,
          sisaSebelum: bon.sisa,
          sisaSesudah: bon.sisa - jumlah,
        },
      });
      return p;
    };

    if (input.mode === "SEMUA") {
      const aktif = bonList.filter((b) => b.sisa > 0);
      const totalDibayar = aktif.reduce((a, b) => a + b.sisa, 0);
      const kembalian = hitungKembalian(input, totalDibayar);

      for (const [i, bon] of aktif.entries()) {
        // Kembalian dicatat di bon terakhir supaya jumlah totalnya tidak dobel
        const kembalianBon =
          kembalian === null ? null : i === aktif.length - 1 ? kembalian : 0;
        await catatBayar(bon, bon.sisa, input.catatan ?? "Pelunasan semua bon", kembalianBon);
        await tx.piutangItem.updateMany({ where: { piutangId: bon.id }, data: { lunas: true } });
        await tx.piutang.update({
          where: { id: bon.id },
          data: { terbayar: bon.total, sisa: 0, status: StatusPiutang.LUNAS },
        });
      }
      return { mode: "SEMUA", totalDibayar, duplikat: false };
    }

    const targetBon = input.piutangId
      ? bonList.find((b) => b.id === input.piutangId)
      : bonList[0];

    if (!targetBon) {
      throw new NotFoundError("Nota bon tidak ditemukan atau sudah lunas");
    }

    if (input.mode === "PER_ITEM") {
      if (!input.itemIds || input.itemIds.length === 0) {
        throw new AppError("Pilih minimal 1 item untuk dibayar", 400, "ITEMS_REQUIRED");
      }
      const targetItems = targetBon.items.filter(
        (i) => input.itemIds!.includes(i.id) && !i.lunas
      );
      if (targetItems.length === 0) {
        throw new AppError("Item belum lunas tidak ditemukan", 400, "NO_UNPAID_ITEMS");
      }

      const jumlahBayar = targetItems.reduce((acc, i) => acc + (i.subtotal - i.terbayar), 0);
      const itemIds = targetItems.map((i) => i.id);
      await tx.$executeRaw`
        UPDATE "PiutangItem"
        SET "terbayar" = "subtotal", "lunas" = true
        WHERE "id" = ANY(${itemIds}::text[])
      `;

      const newTerbayar = Math.min(targetBon.total, targetBon.terbayar + jumlahBayar);
      const newSisa = Math.max(0, targetBon.total - newTerbayar);
      const newStatus = computePiutangStatus(targetBon.total, newTerbayar);

      await catatBayar(
        targetBon,
        jumlahBayar,
        input.catatan ?? `Bayar ${targetItems.length} item`,
        hitungKembalian(input, jumlahBayar)
      );

      const updated = await tx.piutang.update({
        where: { id: targetBon.id },
        data: { terbayar: newTerbayar, sisa: newSisa, status: newStatus },
      });
      return { mode: "PER_ITEM", totalDibayar: jumlahBayar, bon: updated, duplikat: false };
    }

    // Mode PER_NOTA
    const nominal = input.jumlah ?? targetBon.sisa;
    if (nominal > targetBon.sisa) {
      throw new AppError(
        `Pembayaran melebihi sisa piutang (sisa ${targetBon.sisa})`,
        422,
        "PAYMENT_EXCEEDS_REMAINING",
        { sisa: targetBon.sisa }
      );
    }
    const newTerbayar = targetBon.terbayar + nominal;
    const newSisa = Math.max(0, targetBon.total - newTerbayar);
    const newStatus = computePiutangStatus(targetBon.total, newTerbayar);

    await catatBayar(
      targetBon,
      nominal,
      input.catatan ?? "Pembayaran nota",
      hitungKembalian(input, nominal)
    );

    if (newStatus === StatusPiutang.LUNAS) {
      await tx.piutangItem.updateMany({
        where: { piutangId: targetBon.id },
        data: { lunas: true },
      });
    }

    const updated = await tx.piutang.update({
      where: { id: targetBon.id },
      data: { terbayar: newTerbayar, sisa: newSisa, status: newStatus },
    });

    return { mode: "PER_NOTA", totalDibayar: nominal, bon: updated, duplikat: false };
  }, PIUTANG_TX_OPTS);
}
/** Unggah atau ganti bukti pada satu pembayaran piutang yang sudah tercatat. */
export async function uploadBuktiPembayaranPiutang(
  pembayaranId: string,
  input: BuktiPembayaranInput,
  userId: string
) {
  const pembayaran = await prisma.pembayaranPiutang.findUnique({
    where: { id: pembayaranId },
    select: { id: true, piutangId: true, buktiUrl: true, nomorPembayaran: true },
  });
  if (!pembayaran) {
    throw new NotFoundError("Pembayaran piutang tidak ditemukan");
  }

  const { buffer, ext, mime } = validateImageUpload(
    input.filename,
    input.contentType,
    input.base64
  );
  const key = `piutang/${pembayaran.piutangId}/${pembayaran.id}-bukti.${ext}`;
  await uploadObject(key, buffer, mime);

  const updated = await prisma.pembayaranPiutang.update({
    where: { id: pembayaran.id },
    data: { buktiUrl: key },
    select: { id: true, buktiUrl: true },
  });

  await prisma.auditLog.create({
    data: {
      userId,
      aksi: pembayaran.buktiUrl ? "BUKTI_PEMBAYARAN_PIUTANG_DIGANTI" : "BUKTI_PEMBAYARAN_PIUTANG_DIUPLOAD",
      entitas: "PembayaranPiutang",
      entitasId: pembayaran.id,
      detail: {
        nomorPembayaran: pembayaran.nomorPembayaran,
        piutangId: pembayaran.piutangId,
        key,
      },
    },
  });

  return {
    id: updated.id,
    buktiUrl: await signBuktiUrl(updated.buktiUrl),
  };
}


/** Batalkan bon manual (bukan dari checkout) dan kembalikan stok item katalog. */
export async function batalKasbon(piutangId: string, userId: string, alasan?: string) {
  const existing = await prisma.piutang.findUnique({
    where: { id: piutangId },
    include: { items: true, transaksi: { select: { clientRef: true } } },
  });
  if (!existing) throw new NotFoundError("Bon tidak ditemukan");
  if (existing.status === StatusPiutang.DIBATALKAN) return existing;
  if (existing.transaksiId && !isManualKasbonRef(existing.transaksi?.clientRef)) {
    throw new AppError("Bon dari transaksi kasir dibatalkan lewat menu Riwayat transaksi.", 400, "BON_TERKAIT_TRANSAKSI");
  }
  if (existing.terbayar > 0) {
    throw new AppError("Bon yang sudah ada pembayaran tidak dapat dibatalkan.", 409, "BON_SUDAH_DIBAYAR");
  }
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.piutang.updateMany({
      where: { id: piutangId, status: { not: StatusPiutang.DIBATALKAN } },
      data: { status: StatusPiutang.DIBATALKAN, sisa: 0 },
    });
    if (claimed.count === 0) return existing;
    if (existing.transaksiId) {
      await tx.transaksi.updateMany({
        where: { id: existing.transaksiId },
        data: { paymentStatus: "CANCELLED", alasanBatal: alasan ?? null },
      });
    }
    const itemsKatalog = existing.items
      .filter((i) => Boolean(i.produkId))
      .map((i) => ({
        produkId: i.produkId as string,
        namaProduk: i.namaItem,
        qty: i.qty,
        qtyDasar: i.qtyDasar || i.qty,
      }));
    if (itemsKatalog.length) {
      await kembalikanStok(tx, itemsKatalog, {
        referensiTipe: "Piutang",
        referensiId: existing.id,
        keterangan: `Pembatalan bon ${existing.kodeBon}${alasan ? `: ${alasan}` : ""}`,
      });
    }
    await catatAudit(tx, {
      userId,
      aksi: "BON_DIBATALKAN",
      entitas: "Piutang",
      entitasId: existing.id,
      detail: { kodeBon: existing.kodeBon, alasan: alasan ?? null },
    });
    return tx.piutang.findUniqueOrThrow({ where: { id: piutangId } });
  }, PIUTANG_TX_OPTS);
}

/** Koreksi bon manual yang belum dibayar, dengan snapshot satuan dan mutasi stok atomik. */
export async function editKasbon(id: string, input: import("./piutang.schema.js").EditKasbonInput, userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Piutang" WHERE "id" = ${id} FOR UPDATE`;
    const bon = await tx.piutang.findUnique({
      where: { id },
      include: { items: true, transaksi: { select: { clientRef: true } } },
    });
    if (!bon) throw new NotFoundError("Bon tidak ditemukan");
    if (
      (bon.transaksiId && !isManualKasbonRef(bon.transaksi?.clientRef)) ||
      bon.terbayar > 0 ||
      bon.status !== StatusPiutang.BELUM_LUNAS
    ) {
      throw new AppError("Hanya bon manual yang belum dibayar dapat diedit.", 409, "BON_TIDAK_DAPAT_DIEDIT");
    }
    const old = new Map(bon.items.map((item) => [item.id, item]));
    const used = new Set<string>();
    const items = input.items.map((item) => {
      const snapshot = item.id ? old.get(item.id) : undefined;
      if (item.id && (!snapshot || used.has(item.id))) {
        throw new AppError("Item bon tidak valid.", 422, "ITEM_TIDAK_VALID");
      }
      if (item.id) used.add(item.id);
      if (snapshot?.produkId && item.satuan !== snapshot.satuan) {
        throw new AppError("Satuan produk katalog tidak dapat diubah pada bon lama.", 422, "SATUAN_TIDAK_VALID");
      }
      const faktorKonversi = snapshot?.faktorKonversi || 1;
      const qtyDasar = item.qty * faktorKonversi;
      const subtotal = item.qty * item.harga;
      if (qtyDasar > 2_147_483_647 || subtotal > 2_147_483_647) {
        throw new AppError("Jumlah barang atau subtotal terlalu besar.", 422, "NILAI_TERLALU_BESAR");
      }
      return {
        namaItem: item.namaItem, qty: item.qty, harga: item.harga, subtotal,
        satuan: item.satuan, produkId: snapshot?.produkId ?? null,
        satuanJualId: snapshot?.satuanJualId ?? null, faktorKonversi, qtyDasar,
      };
    });
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    if (total > 2_147_483_647) throw new AppError("Total bon terlalu besar.", 422, "NILAI_TERLALU_BESAR");
    const pelanggan = await tx.pelanggan.findUniqueOrThrow({
      where: { id: bon.pelangganId }, include: { piutang: { where: { status: { not: "LUNAS" } } } },
    });
    const sisaLain = pelanggan.piutang.filter((p) => p.id !== id).reduce((sum, p) => sum + p.sisa, 0);
    validatePiutangLimit(sisaLain, total, pelanggan.limitPiutang);

    const oldQty = new Map<string, number>();
    const newQty = new Map<string, number>();
    for (const item of bon.items) if (item.produkId) {
      oldQty.set(item.produkId, (oldQty.get(item.produkId) ?? 0) + (item.qtyDasar || item.qty));
    }
    for (const item of items) if (item.produkId) {
      newQty.set(item.produkId, (newQty.get(item.produkId) ?? 0) + item.qtyDasar);
    }
    const restore = [];
    const consume = [];
    for (const produkId of new Set([...oldQty.keys(), ...newQty.keys()])) {
      const delta = (newQty.get(produkId) ?? 0) - (oldQty.get(produkId) ?? 0);
      if (delta < 0) restore.push({ produkId, namaProduk: produkId, qty: -delta, qtyDasar: -delta });
      if (delta > 0) consume.push({ produkId, namaProduk: produkId, qty: delta, qtyDasar: delta });
    }
    const movement = { referensiTipe: "Piutang", referensiId: id, keterangan: `Koreksi bon ${bon.kodeBon}` };
    if (restore.length) await kembalikanStok(tx, restore, movement);
    if (consume.length) await kurangiStok(tx, consume, movement);
    await tx.piutangItem.deleteMany({ where: { piutangId: id } });
    const updated = await tx.piutang.update({
      where: { id },
      data: {
        total, sisa: total, createdAt: new Date(input.tanggal),
        diambilOleh: input.diambilOleh || null, catatan: input.catatan || null,
        items: { create: items },
      },
      include: { items: true },
    });
    if (bon.transaksiId && isManualKasbonRef(bon.transaksi?.clientRef)) {
      const produkIds = Array.from(
        new Set(items.map((i) => i.produkId).filter((pid): pid is string => Boolean(pid)))
      );
      const produkList = produkIds.length
        ? await tx.produk.findMany({
            where: { id: { in: produkIds } },
            select: { id: true, hargaBeli: true },
          })
        : [];
      const hargaBeliMap = new Map(produkList.map((p) => [p.id, p.hargaBeli]));
      const tanggal = new Date(input.tanggal);
      await tx.transaksiItem.deleteMany({ where: { transaksiId: bon.transaksiId } });
      await tx.transaksi.update({
        where: { id: bon.transaksiId },
        data: {
          subtotal: total,
          total,
          createdAt: tanggal,
          paidAt: tanggal,
          catatan: input.catatan || null,
          items: {
            create: items.map((item) => ({
              produkId: item.produkId,
              namaProduk: item.namaItem,
              qty: item.qty,
              harga: item.harga,
              subtotal: item.subtotal,
              hargaBeli: item.produkId ? hargaBeliMap.get(item.produkId) ?? null : null,
              satuanJualId: item.satuanJualId,
              satuan: item.satuan,
              jumlahJual: item.qty,
              faktorKonversi: item.faktorKonversi,
              hargaSatuan: item.harga,
              qtyDasar: item.qtyDasar,
            })),
          },
        },
      });
    }
    // Riwayat perubahan item: dicatat hanya untuk barang yang benar-benar berubah.
    const dihapus = bon.items
      .filter((item) => !used.has(item.id))
      .map((item) => ({ namaItem: item.namaItem, qty: item.qty, harga: item.harga }));
    type PerubahanRiwayat = {
      jenis: "DITAMBAH" | "DIUBAH";
      namaItem: string;
      qty?: number;
      harga?: number;
      namaItemSebelum?: string;
      qtySebelum?: number;
      qtySesudah?: number;
      hargaSebelum?: number;
      hargaSesudah?: number;
    };
    const perubahan: PerubahanRiwayat[] = [];
    input.items.forEach((src, index) => {
      const baru = items[index];
      const prev = src.id ? old.get(src.id) : undefined;
      if (!prev) {
        perubahan.push({
          jenis: "DITAMBAH",
          namaItem: baru.namaItem,
          qty: baru.qty,
          harga: baru.harga,
        });
        return;
      }
      if (
        prev.namaItem === baru.namaItem &&
        prev.qty === baru.qty &&
        prev.harga === baru.harga
      ) {
        return;
      }
      perubahan.push({
        jenis: "DIUBAH",
        namaItem: baru.namaItem,
        namaItemSebelum: prev.namaItem,
        qtySebelum: prev.qty,
        qtySesudah: baru.qty,
        hargaSebelum: prev.harga,
        hargaSesudah: baru.harga,
      });
    });
    await catatAudit(tx, { userId, aksi: "BON_DIEDIT", entitas: "Piutang", entitasId: id,
      detail: {
        kodeBon: bon.kodeBon,
        totalSebelum: bon.total,
        totalSesudah: total,
        perubahan,
        dihapus,
      } });
    return updated;
  }, PIUTANG_TX_OPTS);
}
