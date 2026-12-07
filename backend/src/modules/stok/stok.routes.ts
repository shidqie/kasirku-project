import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";

export async function stokRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.post("/:produkId/adjust", async (request, reply) => {
    const { produkId } = request.params as { produkId: string };
    const { delta } = z.object({ delta: z.number().int() }).parse(request.body);
    const updated = await prisma.produk.update({
      where: { id: produkId },
      data: { stok: { increment: delta } },
    });
    return reply.send({ ok: true, data: updated });
  });
}
