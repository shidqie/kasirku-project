import { StatusPiutang } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { CreateKasbonInput, PayPiutangInput } from "./piutang.schema.js";
import { piutangRepository } from "./piutang.repository.js";
import { randomUUID } from "node:crypto";
import { catatAudit } from "../../shared/audit.js";
import { catatKas } from "../../shared/kas.js";
import { nomorHarian } from "../../shared/urutan.js";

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

export async function getPiutangDetail(pelangganId: string) {
  const pelanggan = await piutangRepository.findDetailByPelanggan(pelangganId);
  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }
  const totalSisa = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);

  const allPayments = pelanggan.piutang.flatMap((bon) =>
    bon.pembayaran.map((p) => ({
      bonId: bon.id,
      kodeBon: bon.kodeBon,
      nomorPembayaran: p.nomorPembayaran,
      jumlah: p.jumlah,
      metode: p.metode,
      tanggal: p.dibayarPada ? p.dibayarPada.toISOString() : null,
      diterimaOleh: p.diterimaOleh.nama,
      uangDiterima: p.uangDiterima,
      kembalian: p.kembalian,
      buktiUrl: p.buktiUrl ?? null,
      catatan: p.catatan,
    }))
  );

  // Bon dari checkout Kasir tidak punya dibuatOleh, jadi pakai kasir transaksinya.
  // diambilOleh (string) ikut terbawa lewat ...b.
  const bon = pelanggan.piutang.map(({ transaksi, pembayaran, dibuatOleh, ...b }) => ({
    ...b,
    dibuatOleh: dibuatOleh ?? transaksi?.user ?? null,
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

export async function generateKodeBon(): Promise<string> {
  const now = new Date();
  const yy = now.getFullYear() % 100; // e.g. 2026 -> 26
  const mm = String(now.getMonth() + 1).padStart(2, "0"); // 1-12
  const dd = String(now.getDate()).padStart(2, "0"); // 1-31

  const datePrefix = `${yy}${mm}${dd}`; // e.g. "261211"

  // Cari bon terbaru untuk tanggal ini
  const bonTerbaru = await prisma.piutang.findFirst({
    where: {
      kodeBon: {
        startsWith: `BON-${datePrefix}`,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  let nomorUrut = 1;
  if (bonTerbaru) {
    // Ekstrak nomor urut dari kodeBon terbaru (format BON-YYMMDD-NNNN)
    const kodeBonLama = bonTerbaru.kodeBon;
    const urutLama = parseInt(kodeBonLama.split("-")[2], 10);
    if (!isNaN(urutLama)) {
      nomorUrut = urutLama + 1;
    }
  }

  // Pastikan 4 digit dengan padding
  const urutString = String(nomorUrut).padStart(4, "0");

  return `BON-${datePrefix}-${urutString}`;
}

export async function createKasbon(input: CreateKasbonInput, userId?: string) {
  const pelanggan = await prisma.pelanggan.findUnique({
    where: { id: input.pelangganId },
    include: { piutang: { where: { status: { not: "LUNAS" } } } },
  });
  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }

  const sisaAktif = pelanggan.piutang.reduce((acc, b) => acc + b.sisa, 0);
  const itemsPrepared = input.items.map((item) => ({
    produkId: item.produkId,
    namaItem: item.namaItem,
    qty: item.qty,
    harga: item.harga,
    subtotal: item.qty * item.harga,
  }));
  const total = itemsPrepared.reduce((acc, i) => acc + i.subtotal, 0);

  validatePiutangLimit(sisaAktif, total, pelanggan.limitPiutang);

  const kodeBon = await generateKodeBon();
  return prisma.piutang.create({
    data: {
      kodeBon,
      pelangganId: pelanggan.id,
      total,
      terbayar: 0,
      sisa: total,
      status: StatusPiutang.BELUM_LUNAS,
      jatuhTempo: input.jatuhTempo ? new Date(input.jatuhTempo) : undefined,
      catatan: input.catatan,
      diambilOleh: input.diambilOleh || null,
      dibuatOlehId: userId,
      items: { create: itemsPrepared },
    },
    include: { items: true },
  });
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
          buktiUrl: input.buktiUrl,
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
      for (const item of targetItems) {
        await tx.piutangItem.update({
          where: { id: item.id },
          data: { terbayar: item.subtotal, lunas: true },
        });
      }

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
  });
}