import { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { catatAudit } from "../../shared/audit.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { TELEPON_REGEX, normalizeTelepon, teleponVariants } from "../../shared/phone.js";

const hariSchema = z.array(z.number().int().min(0).max(6)).default([]);
const kategoriSchema = z.array(z.string().trim().min(1)).default([]);

const teleponSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    const raw = (v ?? "").trim();
    return raw ? normalizeTelepon(raw) : null;
  })
  .superRefine((v, ctx) => {
    if (v && !TELEPON_REGEX.test(v)) {
      ctx.addIssue({
        code: "custom",
        message: "Nomor HP tidak valid. Harus diawali 8 dan 9–12 digit.",
      });
    }
  });

const createSchema = z.object({
  nama: z.string().trim().min(1, "Nama supplier wajib diisi.").max(100),
  telepon: teleponSchema,
  kategori: kategoriSchema,
  hari: hariSchema,
  aktif: z.boolean().optional(),
});

const updateSchema = z.object({
  nama: z.string().trim().min(1, "Nama supplier wajib diisi.").max(100).optional(),
  telepon: teleponSchema,
  kategori: kategoriSchema.optional(),
  hari: hariSchema.optional(),
  aktif: z.boolean().optional(),
});

const includeSupplier = {
  kategori: { select: { kategoriId: true } },
  hari: { select: { hari: true } },
  _count: { select: { dokumen: true } },
} satisfies Prisma.SupplierInclude;

function format(s: Prisma.SupplierGetPayload<{ include: typeof includeSupplier }>) {
  return {
    id: s.id,
    nama: s.nama,
    telepon: s.telepon,
    aktif: s.aktif,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    kategori: s.kategori.map((k) => k.kategoriId),
    hari: s.hari.map((h) => h.hari).sort((a, b) => a - b),
    jumlahDokumen: s._count.dokumen,
  };
}

function normalHari(hari: number[]) {
  return Array.from(new Set(hari)).sort((a, b) => a - b);
}
function normalKategori(kategori: string[]) {
  return Array.from(new Set(kategori.map((k) => k.trim()).filter(Boolean)));
}

async function pastikanNamaUnik(
  nama: string,
  kecualiId?: string
) {
  const ada = await prisma.supplier.findFirst({
    where: {
      nama: { equals: nama, mode: "insensitive" },
      ...(kecualiId ? { id: { not: kecualiId } } : {}),
    },
    select: { id: true },
  });
  if (ada) {
    throw new AppError(`Supplier "${nama}" sudah terdaftar.`, 409, "SUPPLIER_GANDA");
  }
}

export async function supplierRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.supplierRead)] }, async (request, reply) => {
    const q = request.query as {
      search?: string;
      hari?: string;
      kategori?: string;
      aktif?: string;
    };
    const where: Prisma.SupplierWhereInput = {};
    if (q.aktif === "true" || q.aktif === "1") where.aktif = true;
    if (q.aktif === "false" || q.aktif === "0") where.aktif = false;
    if (q.hari !== undefined && q.hari !== "") where.hari = { some: { hari: Number(q.hari) } };
    if (q.kategori) where.kategori = { some: { kategoriId: q.kategori } };
    const kata = q.search?.trim();
    if (kata) {
      const variants = teleponVariants(kata);
      where.OR = [
        { nama: { contains: kata, mode: "insensitive" } },
        ...(variants.length ? [{ telepon: { in: variants } }] : []),
      ];
    }
    const items = await prisma.supplier.findMany({
      where,
      include: includeSupplier,
      orderBy: { nama: "asc" },
    });
    return reply.send({ ok: true, data: items.map(format) });
  });

  app.get("/:id", { preHandler: [requirePermissions(PERMISSIONS.supplierRead)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const s = await prisma.supplier.findUnique({ where: { id }, include: includeSupplier });
    if (!s) throw new NotFoundError("Supplier tidak ditemukan");
    return reply.send({ ok: true, data: format(s) });
  });

  app.get("/:id/produk", { preHandler: [requirePermissions(PERMISSIONS.supplierRead)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const s = await prisma.supplier.findUnique({
      where: { id },
      include: { kategori: { select: { kategoriId: true } } },
    });
    if (!s) throw new NotFoundError("Supplier tidak ditemukan");
    const kategori = s.kategori.map((k) => k.kategoriId);
    if (kategori.length === 0) return reply.send({ ok: true, data: [] });
    const items = await prisma.produk.findMany({
      where: {
        dihapus: false,
        aktif: true,
        kategori: { in: kategori },
        OR: [{ indukId: { not: null } }, { varian: { none: {} } }],
      },
      include: {
        satuanJual: { where: { aktif: true }, orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
      },
      orderBy: { nama: "asc" },
    });
    return reply.send({ ok: true, data: items });
  });

  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.supplierCreate)] }, async (request, reply) => {
    const body = createSchema.parse(request.body);
    await pastikanNamaUnik(body.nama);
    const kategori = normalKategori(body.kategori);
    const hari = normalHari(body.hari);
    const created = await prisma.$transaction(async (tx) => {
      const s = await tx.supplier.create({
        data: {
          nama: body.nama,
          telepon: body.telepon ?? null,
          aktif: body.aktif ?? true,
          kategori: { create: kategori.map((k) => ({ kategoriId: k })) },
          hari: { create: hari.map((h) => ({ hari: h })) },
        },
        include: includeSupplier,
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "SUPPLIER_DITAMBAH",
        entitas: "Supplier",
        entitasId: s.id,
        detail: { nama: s.nama },
      });
      return s;
    });
    return reply.status(201).send({ ok: true, data: format(created) });
  });

  app.patch("/:id", { preHandler: [requirePermissions(PERMISSIONS.supplierUpdate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = updateSchema.parse(request.body);
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Supplier tidak ditemukan");
    if (body.nama !== undefined && body.nama.toLowerCase() !== existing.nama.toLowerCase()) {
      await pastikanNamaUnik(body.nama, id);
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (body.kategori !== undefined) {
        const kategori = normalKategori(body.kategori);
        await tx.supplierKategori.deleteMany({ where: { supplierId: id } });
        if (kategori.length) {
          await tx.supplierKategori.createMany({
            data: kategori.map((k) => ({ supplierId: id, kategoriId: k })),
          });
        }
      }
      if (body.hari !== undefined) {
        const hari = normalHari(body.hari);
        await tx.supplierHari.deleteMany({ where: { supplierId: id } });
        if (hari.length) {
          await tx.supplierHari.createMany({ data: hari.map((h) => ({ supplierId: id, hari: h })) });
        }
      }
      const s = await tx.supplier.update({
        where: { id },
        data: {
          ...(body.nama !== undefined ? { nama: body.nama } : {}),
          ...(body.telepon !== undefined ? { telepon: body.telepon } : {}),
          ...(body.aktif !== undefined ? { aktif: body.aktif } : {}),
        },
        include: includeSupplier,
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "SUPPLIER_DIUBAH",
        entitas: "Supplier",
        entitasId: id,
        detail: { nama: s.nama, perubahan: Object.keys(body) },
      });
      return s;
    });
    return reply.send({ ok: true, data: format(updated) });
  });

  app.post("/:id/nonaktifkan", { preHandler: [requirePermissions(PERMISSIONS.supplierUpdate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Supplier tidak ditemukan");
    const updated = await prisma.supplier.update({
      where: { id },
      data: { aktif: false },
      include: includeSupplier,
    });
    return reply.send({ ok: true, data: format(updated) });
  });

  app.delete("/:id", { preHandler: [requirePermissions(PERMISSIONS.supplierDelete)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.supplier.findUnique({
      where: { id },
      include: { _count: { select: { dokumen: true } } },
    });
    if (!existing) throw new NotFoundError("Supplier tidak ditemukan");
    if (existing._count.dokumen > 0) {
      throw new AppError(
        "Supplier sudah dipakai pada dokumen stok. Nonaktifkan saja agar riwayat tetap tersimpan.",
        409,
        "SUPPLIER_DIPAKAI"
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.supplier.delete({ where: { id } });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "SUPPLIER_DIHAPUS",
        entitas: "Supplier",
        entitasId: id,
        detail: { nama: existing.nama },
      });
    });
    return reply.send({ ok: true, data: { id } });
  });
}
