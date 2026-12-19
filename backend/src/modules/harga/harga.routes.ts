import { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { catatRiwayatHarga } from "./harga.service.js";
import { emitProdukUpdated } from "../../shared/events.js";

const satuanHargaSchema = z.object({
  id: z.string().min(1),
  hargaJual: z.number().int().positive(),
});

const updateHargaSchema = z
  .object({
    hargaJual: z.number().int().positive().optional(),
    hargaBeli: z.number().int().nonnegative().optional(),
    satuanJual: z.array(satuanHargaSchema).min(1).optional(),
  })
  .refine(
    (v) =>
      v.hargaJual !== undefined ||
      v.hargaBeli !== undefined ||
      v.satuanJual !== undefined,
    { message: "Minimal satu harga wajib diisi." }
  );

export async function hargaRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/riwayat", { preHandler: [requirePermissions(PERMISSIONS.hargaHistoryRead)] }, async (_request, reply) => {
    const items = await prisma.riwayatHarga.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { user: { select: { nama: true } } },
    });
    return reply.send({
      ok: true,
      data: items.map(({ user, ...item }) => ({
        ...item,
        diubahOleh: user?.nama ?? null,
      })),
    });
  });

  app.patch("/:produkId", { preHandler: [requirePermissions(PERMISSIONS.hargaUpdate)] }, async (request, reply) => {
    const { produkId } = request.params as { produkId: string };
    const body = updateHargaSchema.parse(request.body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.produk.findUnique({
        where: { id: produkId },
        include: {
          satuanJual: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
        },
      });
      if (!existing) throw new NotFoundError("Produk tidak ditemukan");

      const base =
        existing.satuanJual.find((s) => s.isDasar) ?? existing.satuanJual[0];
      const targetHarga = new Map<string, number>();
      const satuanById = new Map(existing.satuanJual.map((s) => [s.id, s]));

      for (const item of body.satuanJual ?? []) {
        if (targetHarga.has(item.id)) {
          throw new AppError(
            "Satuan jual yang sama dikirim lebih dari sekali.",
            400,
            "SATUAN_GANDA"
          );
        }
        const unit = satuanById.get(item.id);
        if (!unit) {
          throw new NotFoundError("Satuan jual tidak ditemukan pada produk ini.");
        }
        targetHarga.set(item.id, item.hargaJual);
      }

      if (body.hargaJual !== undefined) {
        if (base) {
          if (
            targetHarga.has(base.id) &&
            targetHarga.get(base.id) !== body.hargaJual
          ) {
            throw new AppError(
              "Harga satuan dasar bertentangan dengan harga produk.",
              400,
              "HARGA_TIDAK_KONSISTEN"
            );
          }
          targetHarga.set(base.id, body.hargaJual);
        }
      }

      const perubahan: { lama: number; baru: number; namaSatuan: string }[] = [];

      for (const [id, hargaBaru] of targetHarga) {
        const unit = satuanById.get(id)!;
        if (unit.hargaJual === hargaBaru) continue;
        await tx.produkSatuan.update({
          where: { id },
          data: { hargaJual: hargaBaru },
        });
        perubahan.push({
          lama: unit.hargaJual,
          baru: hargaBaru,
          namaSatuan: unit.nama,
        });
      }

      let hargaJualBaru = base
        ? targetHarga.get(base.id) ?? base.hargaJual
        : existing.hargaJual;

      if (!base && body.hargaJual !== undefined) {
        hargaJualBaru = body.hargaJual;
        await tx.produkSatuan.create({
          data: {
            produkId,
            nama: existing.satuan || "pcs",
            faktorKonversi: 1,
            hargaJual: body.hargaJual,
            barcode: existing.barcode,
            isDasar: true,
            urutan: 0,
          },
        });
        perubahan.push({
          lama: existing.hargaJual,
          baru: body.hargaJual,
          namaSatuan: existing.satuan || "pcs",
        });
      }

      const hargaBeliBerubah =
        body.hargaBeli !== undefined && body.hargaBeli !== existing.hargaBeli;
      const hargaBeliBaru = body.hargaBeli ?? existing.hargaBeli;

      const result = await tx.produk.update({
        where: { id: produkId },
        data: {
          hargaJual: hargaJualBaru,
          ...(body.hargaBeli !== undefined ? { hargaBeli: body.hargaBeli } : {}),
        },
        include: {
          satuanJual: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
        },
      });

      for (let i = 0; i < perubahan.length; i += 1) {
        const p = perubahan[i];
        await catatRiwayatHarga(tx, {
          produk: existing,
          hargaJualLama: p.lama,
          hargaJualBaru: p.baru,
          namaSatuan: p.namaSatuan,
          ...(i === 0
            ? { hargaBeliLama: existing.hargaBeli, hargaBeliBaru }
            : {}),
          userId: request.user.id,
        });
      }

      if (perubahan.length === 0 && hargaBeliBerubah) {
        await catatRiwayatHarga(tx, {
          produk: existing,
          hargaJualBaru: hargaJualBaru,
          hargaBeliLama: existing.hargaBeli,
          hargaBeliBaru,
          userId: request.user.id,
        });
      }

      return result;
    });

    emitProdukUpdated({ id: produkId });
    return reply.send({ ok: true, data: updated });
  });
}
