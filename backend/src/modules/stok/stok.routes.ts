import { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { catatAudit } from "../../shared/audit.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { ubahStok, statusStok } from "../../shared/stok.js";

const includeStok = {
  satuanJual: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.ProdukInclude;

export function formatStok(
  p: Prisma.ProdukGetPayload<{ include: typeof includeStok }>
) {
  const stok = p.stok;
  const stokMin = p.stokMin;
  const besar = p.satuanJual
    .filter((s) => s.aktif && s.faktorKonversi > 1)
    .sort((a, b) => b.faktorKonversi - a.faktorKonversi)[0];
  return {
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    nama: p.nama,
    kategori: p.kategori,
    satuan: p.satuan,
    hargaBeli: p.hargaBeli,
    hargaJual: p.hargaJual,
    stok,
    stokMin,
    aktif: p.aktif,
    status: statusStok(stok, stokMin),
    perkiraanBesar: besar
      ? { nama: besar.nama, faktorKonversi: besar.faktorKonversi, jumlah: Math.floor(Math.max(stok, 0) / besar.faktorKonversi) }
      : null,
    satuanJual: p.satuanJual,
  };
}

export async function stokRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.stokRead)] }, async (request, reply) => {
    const q = z
      .object({
        search: z.string().optional(),
        status: z.enum(["HABIS", "MENIPIS", "AMAN", "semua"]).optional(),
        kategori: z.string().optional(),
        urut: z.enum(["nama", "stok", "stokMin", "hargaJual"]).optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(request.query);
    const kata = q.search?.trim();
    const where: Prisma.ProdukWhereInput = {
      dihapus: false,
      OR: [{ indukId: { not: null } }, { varian: { none: {} } }],
      ...(q.kategori ? { kategori: q.kategori } : {}),
      ...(kata
        ? {
            AND: [
              {
                OR: [
                  { nama: { contains: kata, mode: "insensitive" } },
                  { sku: { contains: kata, mode: "insensitive" } },
                  { barcode: { contains: kata, mode: "insensitive" } },
                  {
                    satuanJual: {
                      some: {
                        OR: [
                          { nama: { contains: kata, mode: "insensitive" } },
                          { barcode: { contains: kata, mode: "insensitive" } },
                        ],
                      },
                    },
                  },
                ],
              },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.ProdukOrderByWithRelationInput =
      q.urut === "stok" ? { stok: "asc" } : q.urut === "stokMin" ? { stokMin: "asc" } : q.urut === "hargaJual" ? { hargaJual: "desc" } : { nama: "asc" };
    let all = await prisma.produk.findMany({ where, include: includeStok, orderBy });
    let mapped = all.map(formatStok);
    if (q.status && q.status !== "semua") {
      mapped = mapped.filter((p) => p.status === q.status);
    }
    const total = mapped.length;
    const start = (q.page - 1) * q.limit;
    return reply.send({
      ok: true,
      data: mapped.slice(start, start + q.limit),
      total,
      page: q.page,
      limit: q.limit,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    });
  });

  app.get("/:produkId/mutasi", { preHandler: [requirePermissions(PERMISSIONS.stokRead)] }, async (request, reply) => {
    const { produkId } = request.params as { produkId: string };
    const q = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(30),
      })
      .parse(request.query);
    const produk = await prisma.produk.findUnique({
      where: { id: produkId },
      include: includeStok,
    });
    if (!produk || produk.dihapus) throw new NotFoundError("Produk tidak ditemukan");
    const [items, total] = await Promise.all([
      prisma.mutasiStok.findMany({
        where: { produkId },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      prisma.mutasiStok.count({ where: { produkId } }),
    ]);
    return reply.send({
      ok: true,
      data: {
        produk: formatStok(produk),
        mutasi: items,
        total,
        page: q.page,
        limit: q.limit,
        totalPages: Math.max(1, Math.ceil(total / q.limit)),
      },
    });
  });

  app.patch("/:produkId/stok-min", { preHandler: [requirePermissions(PERMISSIONS.stokUpdate)] }, async (request, reply) => {
    const { produkId } = request.params as { produkId: string };
    const { stokMin } = z.object({ stokMin: z.number().int().nonnegative() }).parse(request.body);
    const existing = await prisma.produk.findUnique({ where: { id: produkId } });
    if (!existing || existing.dihapus) throw new NotFoundError("Produk tidak ditemukan");
    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.produk.update({
        where: { id: produkId },
        data: { stokMin },
        include: includeStok,
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "STOK_MIN_DIUBAH",
        entitas: "Produk",
        entitasId: produkId,
        detail: { nama: existing.nama, stokMinLama: existing.stokMin, stokMinBaru: stokMin },
      });
      return p;
    });
    return reply.send({ ok: true, data: formatStok(updated) });
  });

  app.post("/:produkId/adjust", { preHandler: [requirePermissions(PERMISSIONS.stokUpdate)] }, async (request, reply) => {
    const { produkId } = request.params as { produkId: string };
    const { delta, keterangan } = z
      .object({
        delta: z.number().int(),
        keterangan: z.string().trim().max(255).optional(),
      })
      .parse(request.body);
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.produk.findUnique({ where: { id: produkId } });
      if (!existing || existing.dihapus) throw new NotFoundError("Produk tidak ditemukan");
      const hasil = await ubahStok(tx, {
        produkId,
        tipe: "OPNAME",
        qtyDasar: delta,
        referensiTipe: "Penyesuaian",
        keterangan: keterangan ?? `Penyesuaian stok ${existing.nama}`,
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "STOK_DIPERBARUI",
        entitas: "Produk",
        entitasId: produkId,
        detail: {
          nama: existing.nama,
          stokLama: hasil.stokSebelum,
          stokBaru: hasil.stokSesudah,
          delta,
          keterangan,
        },
      });
      return tx.produk.findUniqueOrThrow({ where: { id: produkId }, include: includeStok });
    });
    return reply.send({ ok: true, data: formatStok(updated) });
  });
}
