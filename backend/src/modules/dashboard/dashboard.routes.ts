import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";

export async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/summary", async (request, reply) => {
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
    const tunai = trxHariIni
      .filter((t) => t.metodeBayar === "TUNAI")
      .reduce((acc, t) => acc + t.total, 0);
    const qris = trxHariIni
      .filter((t) => t.metodeBayar === "QRIS")
      .reduce((acc, t) => acc + t.total, 0);

    return reply.send({
      ok: true,
      data: {
        namaPengguna: request.user.nama,
        totalHariIni: omzetHariIni,
        tunai,
        qris,
        jumlahTransaksi: trxHariIni.length,
        // Field lama tetap dipertahankan untuk kompatibilitas.
        omzetHariIni,
        jumlahTransaksiHariIni: trxHariIni.length,
        totalPiutangAktif: piutangAktif._sum.sisa ?? 0,
        jumlahBonAktif: piutangAktif._count.id,
        produkStokRendah,
      },
    });
  });

  // Riwayat perubahan harga belum disimpan di database, jadi untuk sementara
  // endpoint ini mengembalikan daftar kosong agar dashboard tidak error.
  app.get("/price-changes", async (_request, reply) => {
    return reply.send({ ok: true, data: [] });
  });
}
