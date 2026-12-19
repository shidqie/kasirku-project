import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { rentangHariIni } from "../../shared/tanggal.js";

/**
 * Ringkasan dashboard.
 *
 * Filter "hari ini" memakai batas hari WIB (UTC+7) yang eksplisit, bukan
 * `setHours(0,0,0,0)` yang bergantung pada timezone proses server. Kalau
 * server berjalan di UTC, transaksi pukul 00:00–06:59 WIB akan terlewat.
 */
export async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/summary", { preHandler: [requirePermissions(PERMISSIONS.dashboardRead)] }, async (request, reply) => {
    const { start, end } = rentangHariIni();

    const hariIni = (new Date(Date.now() + 7 * 3600e3).getUTCDay() + 6) % 7;
    const [trxHariIni, piutangAktif, produkStokRendah, waitingVerificationQris, produkAktif, supplierDatangHariIni] =
      await Promise.all([
        prisma.transaksi.findMany({
          where: {
            createdAt: { gte: start, lte: end },
            paymentStatus: "PAID",
          },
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
        prisma.payment.count({
          where: { method: "QRIS", status: "WAITING_VERIFICATION" },
        }),
        prisma.produk.findMany({
          where: { aktif: true, dihapus: false, OR: [{ indukId: { not: null } }, { varian: { none: {} } }] },
          select: { stok: true, stokMin: true },
        }),
        prisma.supplier.count({
          where: { aktif: true, hari: { some: { hari: hariIni } } },
        }),
      ]);
    const stokMenipis = produkAktif.filter((p) => p.stok > 0 && p.stok <= p.stokMin).length;
    const stokHabis = produkAktif.filter((p) => p.stok <= 0).length;

    const totalHariIni = trxHariIni.reduce((acc, t) => acc + t.total, 0);
    const tunai = trxHariIni
      .filter((t) => t.metodeBayar === "TUNAI")
      .reduce((acc, t) => acc + t.total, 0);
    const qris = trxHariIni
      .filter((t) => t.metodeBayar === "QRIS")
      .reduce((acc, t) => acc + t.total, 0);

    // Log sementara untuk memastikan rentang & hasil query sesuai harapan.
    request.log.info(
      {
        dari: start.toISOString(),
        sampai: end.toISOString(),
        jumlah: trxHariIni.length,
        totalHariIni,
        tunai,
        qris,
      },
      "[dashboard] ringkasan hari ini"
    );

    return reply.send({
      ok: true,
      data: {
        // Kontrak yang dipakai frontend.
        namaPengguna: request.user.nama,
        totalHariIni,
        tunai,
        qris,
        jumlahTransaksi: trxHariIni.length,
        // Field lama tetap dikirim agar konsumen lain tidak rusak.
        omzetHariIni: totalHariIni,
        jumlahTransaksiHariIni: trxHariIni.length,
        totalPiutangAktif: piutangAktif._sum.sisa ?? 0,
        jumlahBonAktif: piutangAktif._count.id,
        produkStokRendah,
        stokMenipis,
        stokHabis,
        supplierDatangHariIni,
        waitingVerificationQris,
      },
    });
  });

  app.get("/price-changes", { preHandler: [requirePermissions(PERMISSIONS.hargaHistoryRead)] }, async (request, reply) => {
    const { limit } = z
      .object({
        limit: z.coerce.number().int().min(1).max(50).default(10),
      })
      .parse(request.query);

    const riwayat = await prisma.riwayatHarga.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return reply.send({
      ok: true,
      data: riwayat.map((r) => ({
        id: r.id,
        nama: r.namaProduk,
        hargaBaru: r.hargaJualBaru,
        hargaLama: r.hargaJualLama,
      })),
    });
  });
}
