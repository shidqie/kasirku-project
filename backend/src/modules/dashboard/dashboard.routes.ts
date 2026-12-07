import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";

export async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/summary", async (_request, reply) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [trxHariIni, piutangAktif, produkStokRendah] = await Promise.all([
      prisma.transaksi.findMany({
        where: { createdAt: { gte: startOfDay } },
        select: { total: true, metodeBayar: true },
      }),
      prisma.piutang.aggregate({
        where: { status: { not: "LUNAS" } },
        _sum: { sisa: true },
        _count: { id: true },
      }),
      prisma.produk.count({
        where: { aktif: true, stok: { lte: 5 } },
      }),
    ]);

    const omzetHariIni = trxHariIni.reduce((acc, t) => acc + t.total, 0);

    return reply.send({
      ok: true,
      data: {
        omzetHariIni,
        jumlahTransaksiHariIni: trxHariIni.length,
        totalPiutangAktif: piutangAktif._sum.sisa ?? 0,
        jumlahBonAktif: piutangAktif._count.id,
        produkStokRendah,
      },
    });
  });
}
