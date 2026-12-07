import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";

export async function promoRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", async (_req, reply) => {
    const promos = await prisma.promo.findMany({ where: { aktif: true } });
    return reply.send({ ok: true, data: promos });
  });
}
