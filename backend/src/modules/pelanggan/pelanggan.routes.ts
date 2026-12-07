import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { DEFAULT_LIMIT_PIUTANG } from "../../config/constants.js";

const createPelangganSchema = z.object({
  nama: z.string().min(1),
  telepon: z.string().optional(),
  alamat: z.string().optional(),
  limitPiutang: z.number().int().nonnegative().default(DEFAULT_LIMIT_PIUTANG),
  catatan: z.string().optional(),
});

export async function pelangganRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", async (request, reply) => {
    const { search } = request.query as { search?: string };
    const items = await prisma.pelanggan.findMany({
      where: search
        ? {
            OR: [
              { nama: { contains: search, mode: "insensitive" } },
              { telepon: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { nama: "asc" },
    });
    return reply.send({ ok: true, data: items });
  });

  app.post("/", async (request, reply) => {
    const body = createPelangganSchema.parse(request.body);
    const created = await prisma.pelanggan.create({ data: body });
    return reply.status(201).send({ ok: true, data: created });
  });
}
