import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";

export async function hargaRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.patch("/:produkId", async (request, reply) => {
    const { produkId } = request.params as { produkId: string };
    const { hargaJual, hargaBeli } = z
      .object({
        hargaJual: z.number().int().positive(),
        hargaBeli: z.number().int().nonnegative().optional(),
      })
      .parse(request.body);
    const updated = await prisma.produk.update({
      where: { id: produkId },
      data: { hargaJual, ...(hargaBeli !== undefined ? { hargaBeli } : {}) },
    });
    return reply.send({ ok: true, data: updated });
  });
}
