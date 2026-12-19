import { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { catatAudit } from "../../shared/audit.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { nomorBerikutnya, pad } from "../../shared/urutan.js";
import { kodeTanggal, awalHari, akhirHari } from "../../shared/tanggal.js";
import { ubahStok } from "../../shared/stok.js";

const itemSchema = z.object({
  produkId: z.string().min(1),
  qty: z.number().int().positive(),
  satuan: z.string().trim().optional(),
  satuanJualId: z.string().trim().optional(),
  hargaBeli: z.number().int().nonnegative().optional(),
  updatHargaBeli: z.boolean().optional(),
  updateHargaBeli: z.boolean().optional(),
});

const createDokumenSchema = z.object({
  tipe: z.enum(["MASUK", "KELUAR", "OPNAME"]),
  tanggal: z.string().optional(),
  supplierId: z.string().nullable().optional(),
  alasan: z.enum(["RUSAK", "KADALUARSA", "HILANG", "RETUR", "PAKAI_SENDIRI", "LAINNYA"]).optional(),
  nomorFaktur: z.string().trim().max(100).optional().nullable(),
  catatan: z.string().trim().max(500).optional().nullable(),
  idempotencyKey: z.string().trim().optional().nullable(),
  kategori: z.string().optional(),
  items: z.array(itemSchema).default([]),
});

const patchOpnameSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        produkId: z.string().optional(),
        stokFisik: z.number().int().min(0).nullable().optional(),
      })
    )
    .min(1),
});

const includeDokumen = {
  supplier: { select: { id: true, nama: true } },
  items: {
    include: {
      produk: {
        select: { id: true, nama: true, sku: true, barcode: true, satuan: true, stok: true, hargaJual: true, hargaBeli: true },
      },
    },
  },
} satisfies Prisma.DokumenStokInclude;

function formatDokumen(d: Prisma.DokumenStokGetPayload<{ include: typeof includeDokumen }>) {
  return {
    id: d.id,
    kode: d.kode,
    tipe: d.tipe,
    tanggal: d.tanggal,
    supplierId: d.supplierId,
    supplier: d.supplier,
    alasan: d.alasan,
    nomorFaktur: d.nomorFaktur,
    catatan: d.catatan,
    status: d.status,
    idempotencyKey: d.idempotencyKey,
    dibuatOlehId: d.dibuatOlehId,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    jumlahItem: d.items.length,
    totalQty: d.items.reduce((acc, i) => acc + Math.abs(i.qtyDasar), 0),
    items: d.items.map((i) => ({
      id: i.id,
      produkId: i.produkId,
      produk: i.produk,
      satuan: i.satuan,
      qty: i.qty,
      faktorKonversi: i.faktorKonversi,
      qtyDasar: i.qtyDasar,
      hargaBeli: i.hargaBeli,
      stokSistem: i.stokSistem,
      stokFisik: i.stokFisik,
    })),
  };
}

const PREFIX: Record<string, string> = { MASUK: "BM", KELUAR: "BK", OPNAME: "SO" };

async function kodeDokumen(tx: Prisma.TransactionClient, tipe: string) {
  const prefix = PREFIX[tipe] ?? "BM";
  const tgl = kodeTanggal().slice(2);
  const nama = `${prefix}-${tgl}`;
  const urut = await nomorBerikutnya(tx, nama);
  return `${prefix}-${tgl}-${pad(urut)}`;
}

function pilihSatuan(
  produk: { nama: string; satuan: string; satuanJual: { id: string; nama: string; faktorKonversi: number; isDasar: boolean; aktif: boolean }[] },
  item: { satuan?: string; satuanJualId?: string }
) {
  let satuan = null;
  if (item.satuanJualId) {
    satuan = produk.satuanJual.find((s) => s.id === item.satuanJualId && s.aktif);
    if (!satuan) throw new AppError(`Satuan tidak tersedia untuk produk ${produk.nama}`, 422, "SATUAN_TIDAK_TERSEDIA");
  } else if (item.satuan) {
    const cari = item.satuan.trim().toLowerCase();
    satuan = produk.satuanJual.find((s) => s.aktif && s.nama.toLowerCase() === cari);
    if (!satuan) throw new AppError(`Satuan "${item.satuan}" tidak tersedia untuk produk ${produk.nama}`, 422, "SATUAN_TIDAK_TERSEDIA");
  } else {
    satuan = produk.satuanJual.find((s) => s.aktif && s.isDasar) ?? produk.satuanJual.find((s) => s.aktif);
    if (!satuan) throw new AppError(`Satuan dasar produk ${produk.nama} tidak ditemukan`, 422, "SATUAN_TIDAK_TERSEDIA");
  }
  return satuan;
}

export async function dokumenStokRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.dokumenStokRead)] }, async (request, reply) => {
    const q = z
      .object({
        tipe: z.enum(["MASUK", "KELUAR", "OPNAME"]).optional(),
        status: z.enum(["SELESAI", "DIBATALKAN", "DRAFT"]).optional(),
        supplierId: z.string().optional(),
        dari: z.string().optional(),
        sampai: z.string().optional(),
        search: z.string().optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(request.query);
    const where: Prisma.DokumenStokWhereInput = {
      ...(q.tipe ? { tipe: q.tipe } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.supplierId ? { supplierId: q.supplierId } : {}),
    };
    if (q.dari || q.sampai) {
      where.tanggal = {};
      if (q.dari) where.tanggal.gte = awalHari(q.dari);
      if (q.sampai) where.tanggal.lte = akhirHari(q.sampai);
    }
    const kata = q.search?.trim();
    if (kata) {
      where.OR = [
        { kode: { contains: kata, mode: "insensitive" } },
        { nomorFaktur: { contains: kata, mode: "insensitive" } },
        { catatan: { contains: kata, mode: "insensitive" } },
        { supplier: { nama: { contains: kata, mode: "insensitive" } } },
      ];
    }
    const [items, total] = await Promise.all([
      prisma.dokumenStok.findMany({
        where,
        include: includeDokumen,
        orderBy: [{ tanggal: "desc" }, { createdAt: "desc" }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      prisma.dokumenStok.count({ where }),
    ]);
    return reply.send({
      ok: true,
      data: items.map(formatDokumen),
      total,
      page: q.page,
      limit: q.limit,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    });
  });

  app.get("/:id", { preHandler: [requirePermissions(PERMISSIONS.dokumenStokRead)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const d = await prisma.dokumenStok.findUnique({ where: { id }, include: includeDokumen });
    if (!d) throw new NotFoundError("Dokumen stok tidak ditemukan");
    return reply.send({ ok: true, data: formatDokumen(d) });
  });

  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.dokumenStokCreate)] }, async (request, reply) => {
    const body = createDokumenSchema.parse(request.body);
    if (body.tipe === "KELUAR" && !body.alasan) {
      throw new AppError("Alasan barang keluar wajib dipilih", 400, "ALASAN_WAJIB");
    }
    if (body.tipe !== "OPNAME" && body.items.length === 0) {
      throw new AppError("Daftar barang tidak boleh kosong", 400, "ITEM_KOSONG");
    }
    if (body.idempotencyKey) {
      const ada = await prisma.dokumenStok.findUnique({
        where: { idempotencyKey: body.idempotencyKey },
        include: includeDokumen,
      });
      if (ada) return reply.send({ ok: true, data: formatDokumen(ada), deduplicated: true });
    }
    const tanggal = body.tanggal ? new Date(body.tanggal) : new Date();
    if (Number.isNaN(tanggal.getTime())) {
      throw new AppError("Tanggal tidak valid", 400, "TANGGAL_TIDAK_VALID");
    }

    const created = await prisma.$transaction(async (tx) => {
      if (body.tipe === "OPNAME") {
        const produk = await tx.produk.findMany({
          where: {
            dihapus: false,
            aktif: true,
            ...(body.kategori ? { kategori: body.kategori } : {}),
            OR: [{ indukId: { not: null } }, { varian: { none: {} } }],
          },
          orderBy: { nama: "asc" },
          select: { id: true, stok: true },
        });
        if (produk.length === 0) throw new AppError("Tidak ada produk untuk stok opname", 400, "PRODUK_KOSONG");
        const kode = await kodeDokumen(tx, "OPNAME");
        const doc = await tx.dokumenStok.create({
          data: {
            kode,
            tipe: "OPNAME",
            tanggal,
            status: "DRAFT",
            catatan: body.catatan ?? null,
            idempotencyKey: body.idempotencyKey || null,
            dibuatOlehId: request.user.id,
            items: {
              create: produk.map((p) => ({
                produkId: p.id,
                satuan: "dasar",
                qty: 0,
                faktorKonversi: 1,
                qtyDasar: 0,
                stokSistem: p.stok,
                stokFisik: null,
              })),
            },
          },
          include: includeDokumen,
        });
        await catatAudit(tx, {
          userId: request.user.id,
          aksi: "OPNAME_DIMULAI",
          entitas: "DokumenStok",
          entitasId: doc.id,
          detail: { kode, jumlahProduk: produk.length, kategori: body.kategori ?? null },
        });
        return doc;
      }

      if (body.supplierId) {
        const sup = await tx.supplier.findUnique({ where: { id: body.supplierId }, select: { id: true } });
        if (!sup) throw new NotFoundError("Supplier tidak ditemukan");
      }

      const produkIds = Array.from(new Set(body.items.map((i) => i.produkId)));
      const produkList = await tx.produk.findMany({
        where: { id: { in: produkIds }, dihapus: false },
        include: {
          satuanJual: { where: { aktif: true }, orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
        },
      });
      const produkMap = new Map(produkList.map((p) => [p.id, p]));

      const prepared = body.items.map((item) => {
        const produk = produkMap.get(item.produkId);
        if (!produk) throw new NotFoundError("Produk tidak ditemukan");
        const satuan = pilihSatuan(produk, item);
        const qtyDasar = item.qty * satuan.faktorKonversi;
        return { item, produk, satuan, qtyDasar };
      });

      const kode = await kodeDokumen(tx, body.tipe);
      const doc = await tx.dokumenStok.create({
        data: {
          kode,
          tipe: body.tipe,
          tanggal,
          supplierId: body.supplierId || null,
          alasan: body.tipe === "KELUAR" ? body.alasan : null,
          nomorFaktur: body.nomorFaktur?.trim() || null,
          catatan: body.catatan?.trim() || null,
          status: "SELESAI",
          idempotencyKey: body.idempotencyKey || null,
          dibuatOlehId: request.user.id,
          items: {
            create: prepared.map((p) => ({
              produkId: p.produk.id,
              satuan: p.satuan.nama,
              qty: p.item.qty,
              faktorKonversi: p.satuan.faktorKonversi,
              qtyDasar: p.qtyDasar,
              hargaBeli: p.item.hargaBeli ?? null,
            })),
          },
        },
      });

      for (const p of prepared) {
        await ubahStok(tx, {
          produkId: p.produk.id,
          tipe: body.tipe === "MASUK" ? "MASUK" : "KELUAR",
          qtyDasar: body.tipe === "MASUK" ? p.qtyDasar : -p.qtyDasar,
          referensiTipe: "DokumenStok",
          referensiId: doc.id,
          keterangan: `${body.tipe === "MASUK" ? "Barang masuk" : "Barang keluar"} ${kode}`,
          createdAt: tanggal,
        });
        const updateHarga = p.item.updateHargaBeli ?? p.item.updatHargaBeli;
        if (body.tipe === "MASUK" && p.item.hargaBeli !== undefined && updateHarga) {
          await tx.produk.update({
            where: { id: p.produk.id },
            data: { hargaBeli: p.item.hargaBeli },
          });
        }
      }

      await catatAudit(tx, {
        userId: request.user.id,
        aksi: body.tipe === "MASUK" ? "BARANG_MASUK_DICATAT" : "BARANG_KELUAR_DICATAT",
        entitas: "DokumenStok",
        entitasId: doc.id,
        detail: { kode, jumlahItem: prepared.length, supplierId: body.supplierId ?? null },
      });

      return tx.dokumenStok.findUniqueOrThrow({ where: { id: doc.id }, include: includeDokumen });
    });

    return reply.status(201).send({ ok: true, data: formatDokumen(created) });
  });

  app.patch("/:id", { preHandler: [requirePermissions(PERMISSIONS.dokumenStokCreate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = patchOpnameSchema.parse(request.body);
    const doc = await prisma.dokumenStok.findUnique({ where: { id }, include: { items: true } });
    if (!doc) throw new NotFoundError("Dokumen stok tidak ditemukan");
    if (doc.tipe !== "OPNAME" || doc.status !== "DRAFT") {
      throw new AppError("Hanya draft stok opname yang dapat diisi", 409, "BUKAN_DRAFT_OPNAME");
    }
    const updated = await prisma.$transaction(async (tx) => {
      for (const input of body.items) {
        const target = doc.items.find((i) => (input.id ? i.id === input.id : i.produkId === input.produkId));
        if (!target) throw new NotFoundError("Item opname tidak ditemukan");
        await tx.dokumenStokItem.update({
          where: { id: target.id },
          data: { stokFisik: input.stokFisik ?? null },
        });
      }
      return tx.dokumenStok.findUniqueOrThrow({ where: { id }, include: includeDokumen });
    });
    return reply.send({ ok: true, data: formatDokumen(updated) });
  });

  app.post("/:id/selesai", { preHandler: [requirePermissions(PERMISSIONS.dokumenStokCreate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const doc = await prisma.dokumenStok.findUnique({ where: { id }, include: { items: true } });
    if (!doc) throw new NotFoundError("Dokumen stok tidak ditemukan");
    if (doc.tipe !== "OPNAME" || doc.status !== "DRAFT") {
      throw new AppError("Hanya draft stok opname yang dapat diselesaikan", 409, "BUKAN_DRAFT_OPNAME");
    }
    const diisi = doc.items.filter((i) => i.stokFisik !== null);
    if (diisi.length === 0) {
      throw new AppError("Isi minimal satu stok fisik sebelum menyelesaikan opname", 400, "OPNAME_KOSONG");
    }
    const peringatan: { produkId: string; nama: string; stokSistem: number; stokTerkini: number }[] = [];
    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      for (const item of diisi) {
        const produk = await tx.produk.findUnique({ where: { id: item.produkId } });
        if (!produk) throw new NotFoundError("Produk pada opname tidak ditemukan");
        const stokTerkini = produk.stok;
        if (item.stokSistem !== null && stokTerkini !== item.stokSistem) {
          peringatan.push({
            produkId: produk.id,
            nama: produk.nama,
            stokSistem: item.stokSistem,
            stokTerkini,
          });
        }
        const delta = (item.stokFisik ?? 0) - stokTerkini;
        if (delta !== 0) {
          await ubahStok(tx, {
            produkId: produk.id,
            tipe: "OPNAME",
            qtyDasar: delta,
            referensiTipe: "DokumenStok",
            referensiId: doc.id,
            keterangan: `Stok opname ${doc.kode}`,
            createdAt: now,
          });
        }
        await tx.dokumenStokItem.update({
          where: { id: item.id },
          data: {
            qtyDasar: delta,
            qty: Math.abs(delta),
            satuan: produk.satuan,
            faktorKonversi: 1,
          },
        });
      }
      const updated = await tx.dokumenStok.update({
        where: { id },
        data: { status: "SELESAI" },
        include: includeDokumen,
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "OPNAME_DISELESAIKAN",
        entitas: "DokumenStok",
        entitasId: id,
        detail: { kode: doc.kode, jumlahItemDiisi: diisi.length },
      });
      return updated;
    });
    return reply.send({ ok: true, data: formatDokumen(result), peringatan });
  });

  app.post("/:id/batal", { preHandler: [requirePermissions(PERMISSIONS.dokumenStokCreate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const doc = await prisma.dokumenStok.findUnique({ where: { id }, include: { items: true } });
    if (!doc) throw new NotFoundError("Dokumen stok tidak ditemukan");
    if (doc.status === "DIBATALKAN") return reply.send({ ok: true, data: formatDokumen(await prisma.dokumenStok.findUniqueOrThrow({ where: { id }, include: includeDokumen })) });
    const result = await prisma.$transaction(async (tx) => {
      if (doc.status === "SELESAI") {
        for (const item of doc.items) {
          const qtyDasar = item.qtyDasar;
          if (qtyDasar === 0) continue;
          if (doc.tipe === "MASUK") {
            const produk = await tx.produk.findUnique({ where: { id: item.produkId }, select: { nama: true, stok: true } });
            if (!produk) throw new NotFoundError("Produk pada dokumen tidak ditemukan");
            if (produk.stok < qtyDasar) {
              throw new AppError(
                `Stok ${produk.nama} tidak mencukupi untuk membatalkan barang masuk (tersedia ${produk.stok}, dibutuhkan ${qtyDasar})`,
                422,
                "STOK_TIDAK_CUKUP"
              );
            }
            await ubahStok(tx, {
              produkId: item.produkId,
              tipe: "PEMBATALAN",
              qtyDasar: -qtyDasar,
              referensiTipe: "DokumenStok",
              referensiId: doc.id,
              keterangan: `Pembatalan ${doc.kode}`,
            });
          } else if (doc.tipe === "KELUAR") {
            await ubahStok(tx, {
              produkId: item.produkId,
              tipe: "PEMBATALAN",
              qtyDasar: qtyDasar,
              referensiTipe: "DokumenStok",
              referensiId: doc.id,
              keterangan: `Pembatalan ${doc.kode}`,
            });
          } else if (doc.tipe === "OPNAME") {
            await ubahStok(tx, {
              produkId: item.produkId,
              tipe: "PEMBATALAN",
              qtyDasar: -qtyDasar,
              referensiTipe: "DokumenStok",
              referensiId: doc.id,
              keterangan: `Pembatalan ${doc.kode}`,
            });
          }
        }
      }
      const updated = await tx.dokumenStok.update({
        where: { id },
        data: { status: "DIBATALKAN" },
        include: includeDokumen,
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "DOKUMEN_STOK_DIBATALKAN",
        entitas: "DokumenStok",
        entitasId: id,
        detail: { kode: doc.kode, tipe: doc.tipe, statusLama: doc.status },
      });
      return updated;
    });
    return reply.send({ ok: true, data: formatDokumen(result) });
  });
}
