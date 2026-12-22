import { StatusPiutang } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { teleponVariants } from "../../shared/phone.js";

export const piutangRepository = {
  async findAllSummary(search?: string, status?: StatusPiutang) {
    return prisma.pelanggan.findMany({
      where: search
        ? {
            OR: [
              { nama: { contains: search, mode: "insensitive" } },
              { telepon: { contains: search, mode: "insensitive" } },
              // 0812… juga menemukan +62812… dan sebaliknya
              ...teleponVariants(search).map((t) => ({ telepon: { contains: t } })),
            ],
          }
        : undefined,
      include: {
        piutang: {
          where: status ? { status } : undefined,
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { nama: "asc" },
    });
  },

  async findDetailByPelanggan(pelangganId: string) {
    return prisma.pelanggan.findUnique({
      where: { id: pelangganId },
      include: {
        piutang: {
          orderBy: { createdAt: "desc" },
          include: {
            items: true,
            // Hanya ambil nama, jangan kirim data user lain (mis. passwordHash).
            // diambilOleh adalah kolom String biasa, jadi ikut terambil otomatis.
            dibuatOleh: { select: { nama: true } },
            transaksi: {
              select: {
                clientRef: true,
                user: { select: { nama: true } },
              },
            },
            pembayaran: {
              orderBy: { dibayarPada: "desc" },
              include: { diterimaOleh: { select: { nama: true } } },
            },
          },
        },
      },
    });
  },
};