import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { NotFoundError } from "../../shared/errors.js";
import { catatRiwayatHarga } from "./harga.service.js";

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

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.produk.findUnique({ where: { id: produkId } });
      if (!existing) throw new NotFoundError("Produk tidak ditemukan");

      const result = await tx.produk.update({
        where: { id: produkId },
        data: { hargaJual, ...(hargaBeli !== undefined ? { hargaBeli } : {}) },
      });

      await catatRiwayatHarga(tx, {
        produk: existing,
        hargaJualBaru: hargaJual,
        hargaBeliBaru: hargaBeli,
        userId: request.user.id,
      });

      return result;
    });

    return reply.send({ ok: true, data: updated });
  });
}
