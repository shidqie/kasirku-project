import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";

export async function laporanRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/harian", async (_req, reply) => {
    const list = await prisma.transaksi.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      select: { id: true, kode: true, metodeBayar: true, total: true, createdAt: true },
    });
    const totalOmzet = list.reduce((a, b) => a + b.total, 0);
    return reply.send({ ok: true, data: { totalOmzet, count: list.length, items: list } });
  });
}
