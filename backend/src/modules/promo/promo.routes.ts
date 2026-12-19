import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { NotFoundError } from "../../shared/errors.js";

const promoSchema = z.object({
  nama: z.string().min(1),
  jenis: z.string().min(1),
  nilai: z.number().int().nonnegative(),
  minBelanja: z.number().int().nonnegative().default(0),
  berlakuDari: z.string().optional(),
  berlakuSampai: z.string().optional(),
  aktif: z.boolean().default(true),
});

export async function promoRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.produkRead)] }, async (_req, reply) => {
    const promos = await prisma.promo.findMany({
      orderBy: { createdAt: "desc" },
    });
    return reply.send({ ok: true, data: promos });
  });

  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.produkUpdate)] }, async (request, reply) => {
    const body = promoSchema.parse(request.body);
    const created = await prisma.promo.create({
      data: {
        nama: body.nama,
        jenis: body.jenis,
        nilai: body.nilai,
        minBelanja: body.minBelanja,
        berlakuDari: body.berlakuDari ? new Date(body.berlakuDari) : new Date(),
        berlakuSampai: body.berlakuSampai
          ? new Date(body.berlakuSampai)
          : new Date(Date.now() + 30 * 86400_000),
        aktif: body.aktif,
      },
    });
    return reply.status(201).send({ ok: true, data: created });
  });

  app.patch("/:id", { preHandler: [requirePermissions(PERMISSIONS.produkUpdate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = promoSchema.partial().parse(request.body);
    const existing = await prisma.promo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Promo tidak ditemukan");

    const updated = await prisma.promo.update({
      where: { id },
      data: {
        ...(body.nama !== undefined ? { nama: body.nama } : {}),
        ...(body.jenis !== undefined ? { jenis: body.jenis } : {}),
        ...(body.nilai !== undefined ? { nilai: body.nilai } : {}),
        ...(body.minBelanja !== undefined ? { minBelanja: body.minBelanja } : {}),
        ...(body.berlakuDari !== undefined
          ? { berlakuDari: new Date(body.berlakuDari) }
          : {}),
        ...(body.berlakuSampai !== undefined
          ? { berlakuSampai: new Date(body.berlakuSampai) }
          : {}),
        ...(body.aktif !== undefined ? { aktif: body.aktif } : {}),
      },
    });
    return reply.send({ ok: true, data: updated });
  });

  app.delete("/:id", { preHandler: [requirePermissions(PERMISSIONS.produkDelete)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.promo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Promo tidak ditemukan");
    await prisma.promo.delete({ where: { id } });
    return reply.send({ ok: true, data: { id } });
  });
}
