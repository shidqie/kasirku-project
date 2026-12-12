import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { NotFoundError } from "../../shared/errors.js";
import { catatRiwayatHarga } from "../harga/harga.service.js";

const createProdukSchema = z.object({
  sku: z.string().min(1),
  barcode: z.string().optional(),
  nama: z.string().min(1),
  kategori: z.string().default("Umum"),
  satuan: z.string().default("pcs"),
  hargaBeli: z.number().int().nonnegative().default(0),
  hargaJual: z.number().int().positive(),
  stok: z.number().int().nonnegative().default(0),
  stokMin: z.number().int().nonnegative().default(5),
});

const updateProdukSchema = createProdukSchema.partial();

export async function produkRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", async (request, reply) => {
    const { search, kategori } = request.query as {
      search?: string;
      kategori?: string;
    };
    const items = await prisma.produk.findMany({
      where: {
        aktif: true,
        ...(kategori ? { kategori } : {}),
        ...(search
          ? {
              OR: [
                { nama: { contains: search, mode: "insensitive" } },
                { sku: { contains: search, mode: "insensitive" } },
                { barcode: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { nama: "asc" },
    });
    return reply.send({ ok: true, data: items });
  });

  app.post("/", async (request, reply) => {
    const body = createProdukSchema.parse(request.body);
    const created = await prisma.produk.create({ data: body });
    return reply.status(201).send({ ok: true, data: created });
  });

  app.patch("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = updateProdukSchema.parse(request.body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.produk.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Produk tidak ditemukan");

      const result = await tx.produk.update({ where: { id }, data: body });

      // Edit produk juga bisa mengubah harga: catat riwayat bila berubah.
      await catatRiwayatHarga(tx, {
        produk: existing,
        hargaJualBaru: body.hargaJual ?? existing.hargaJual,
        hargaBeliBaru: body.hargaBeli ?? existing.hargaBeli,
        userId: request.user.id,
      });

      return result;
    });

    return reply.send({ ok: true, data: updated });
  });
}
