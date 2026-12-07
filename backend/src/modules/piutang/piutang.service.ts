import { StatusPiutang } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { CreateKasbonInput, PayPiutangInput } from "./piutang.schema.js";
import { piutangRepository } from "./piutang.repository.js";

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
  return {
    pelanggan: {
      id: pelanggan.id,
      nama: pelanggan.nama,
      telepon: pelanggan.telepon,
      alamat: pelanggan.alamat,
      limitPiutang: pelanggan.limitPiutang,
    },
    totalSisa,
    bon: pelanggan.piutang,
  };
}

export async function createKasbon(input: CreateKasbonInput) {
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

  const kodeBon = `BON-${Date.now()}`;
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
      items: { create: itemsPrepared },
    },
    include: { items: true },
  });
}

export async function payPiutang(pelangganId: string, input: PayPiutangInput) {
  return prisma.$transaction(async (tx) => {
    const bonList = await tx.piutang.findMany({
      where: { pelangganId, status: { not: StatusPiutang.LUNAS } },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    });

    if (bonList.length === 0) {
      throw new AppError("Tidak ada piutang aktif untuk pelanggan ini", 400, "NO_ACTIVE_PIUTANG");
    }

    if (input.mode === "SEMUA") {
      let totalDibayar = 0;
      for (const bon of bonList) {
        if (bon.sisa <= 0) continue;
        await tx.pembayaranPiutang.create({
          data: {
            piutangId: bon.id,
            jumlah: bon.sisa,
            metode: input.metode,
            catatan: input.catatan ?? "Pelunasan semua bon",
          },
        });
        await tx.piutangItem.updateMany({
          where: { piutangId: bon.id },
          data: { lunas: true },
        });
        await tx.piutang.update({
          where: { id: bon.id },
          data: {
            terbayar: bon.total,
            sisa: 0,
            status: StatusPiutang.LUNAS,
          },
        });
        totalDibayar += bon.sisa;
      }
      return { mode: "SEMUA", totalDibayar };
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

      await tx.pembayaranPiutang.create({
        data: {
          piutangId: targetBon.id,
          jumlah: jumlahBayar,
          metode: input.metode,
          catatan: input.catatan ?? `Bayar ${targetItems.length} item`,
        },
      });

      const updated = await tx.piutang.update({
        where: { id: targetBon.id },
        data: { terbayar: newTerbayar, sisa: newSisa, status: newStatus },
      });
      return { mode: "PER_ITEM", totalDibayar: jumlahBayar, bon: updated };
    }

    // Mode PER_NOTA
    const nominal = input.jumlah ?? targetBon.sisa;
    const jumlahBayar = Math.min(nominal, targetBon.sisa);
    const newTerbayar = targetBon.terbayar + jumlahBayar;
    const newSisa = Math.max(0, targetBon.total - newTerbayar);
    const newStatus = computePiutangStatus(targetBon.total, newTerbayar);

    await tx.pembayaranPiutang.create({
      data: {
        piutangId: targetBon.id,
        jumlah: jumlahBayar,
        metode: input.metode,
        catatan: input.catatan ?? "Pembayaran nota",
      },
    });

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

    return { mode: "PER_NOTA", totalDibayar: jumlahBayar, bon: updated };
  });
}
