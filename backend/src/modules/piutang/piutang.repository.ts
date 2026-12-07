import { StatusPiutang } from "@prisma/client";
import { prisma } from "../../shared/db.js";

export const piutangRepository = {
  async findAllSummary(search?: string, status?: StatusPiutang) {
    return prisma.pelanggan.findMany({
      where: search
        ? {
            OR: [
              { nama: { contains: search, mode: "insensitive" } },
              { telepon: { contains: search, mode: "insensitive" } },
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
            pembayaran: { orderBy: { createdAt: "desc" } },
          },
        },
      },
    });
  },
};
