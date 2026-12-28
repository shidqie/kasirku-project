import crypto from "node:crypto";
import { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { assertPermission, requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { catatAudit } from "../../shared/audit.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { emitProdukUpdated } from "../../shared/events.js";
import { catatRiwayatHarga } from "../harga/harga.service.js";
import { ubahStok } from "../../shared/stok.js";
import {
  normalisasiSatuanJual,
  pastikanBarcodeUnik,
  simpanSatuanJual,
  isDasarFallback,
  type NormalizedSatuan,
  type SatuanJualInput,
} from "./satuan.js";

const satuanJualSchema = z.object({
  id: z.string().optional(),
  nama: z.string().trim().min(1),
  faktorKonversi: z.number().int().positive().default(1),
  hargaJual: z.number().int().positive(),
  barcode: z.string().trim().optional().nullable(),
  isDasar: z.boolean().optional(),
  aktif: z.boolean().optional(),
  urutan: z.number().int().nonnegative().optional(),
});

const varianBaruSchema = z.object({
  atribut: z.string().trim().min(1),
  barcode: z.string().trim().optional().nullable(),
  foto: z.string().optional().nullable(),
  satuan: z.string().trim().optional(),
  hargaBeli: z.number().int().nonnegative().default(0),
  hargaJual: z.number().int().nonnegative(),
  stok: z.number().int().nonnegative().default(0),
  stokMin: z.number().int().nonnegative().default(5),
  satuanJual: z.array(satuanJualSchema).optional(),
});

const createProdukSchema = z.object({
  sku: z.string().min(1).optional(),
  barcode: z.string().trim().optional().nullable(),
  nama: z.string().min(1),
  merek: z.string().trim().optional().nullable(),
  foto: z.string().optional().nullable(),
  kategori: z.string().default("Umum"),
  satuan: z.string().default("pcs"),
  hargaBeli: z.number().int().nonnegative().default(0),
  hargaJual: z.number().int().nonnegative(),
  stok: z.number().int().nonnegative().default(0),
  stokMin: z.number().int().nonnegative().default(5),
  satuanJual: z.array(satuanJualSchema).optional(),
  varian: z.array(varianBaruSchema).optional(),
});

const updateProdukSchema = createProdukSchema.partial().extend({
  aktif: z.boolean().optional(),
  atribut: z.string().trim().optional().nullable(),
});

const satuanCreateSchema = satuanJualSchema.omit({ id: true });
const satuanUpdateSchema = satuanJualSchema.partial().omit({ id: true });

const produkInclude = {
  satuanJual: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
  varian: {
    where: { dihapus: false },
    orderBy: { createdAt: "asc" },
    include: { satuanJual: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] } },
  },
} satisfies Prisma.ProdukInclude;

const tambahVarianSchema = z.object({
  varian: z.array(varianBaruSchema).min(1),
});

function namaLengkapVarian(namaInduk: string, atribut: string) {
  const induk = namaInduk.trim();
  const v = atribut.trim();
  if (!v) return induk;
  if (v.toLowerCase().startsWith(induk.toLowerCase())) return v;
  return `${induk} ${v}`;
}

function siapkanVarian(
  item: z.infer<typeof varianBaruSchema>,
  induk: {
    nama: string;
    kategori: string;
    satuan: string;
    merek?: string | null;
    foto?: string | null;
  }
) {
  const satuanAwal = item.satuanJual?.length
    ? item.satuanJual
    : [
        isDasarFallback({
          satuan: item.satuan ?? induk.satuan,
          hargaJual: item.hargaJual,
          barcode: item.barcode,
        }),
      ];
  const satuan = normalisasiSatuanJual(satuanAwal);
  const base = satuan.find((s) => s.isDasar)!;
  return {
    nama: item.atribut,
    atribut: item.atribut,
    namaLengkap: namaLengkapVarian(induk.nama, item.atribut),
    barcode: base.barcode,
    kategori: induk.kategori,
    merek: induk.merek ?? null,
    foto: item.foto ?? induk.foto ?? null,
    satuan: base.nama,
    hargaBeli: item.hargaBeli,
    hargaJual: base.hargaJual,
    stok: item.stok,
    stokMin: item.stokMin,
    satuanJual: satuan,
  };
}

async function skuUnik(tx: Prisma.TransactionClient, dasar?: string) {
  if (dasar) return dasar;
  for (let i = 0; i < 10; i += 1) {
    const kandidat = `PRD-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    const ada = await tx.produk.findUnique({ where: { sku: kandidat }, select: { id: true } });
    if (!ada) return kandidat;
  }
  throw new AppError("Gagal membuat SKU unik.", 500, "SKU_GAGAL");
}

async function skuVarianUnik(tx: Prisma.TransactionClient, indukSku: string, mulai: number) {
  let urutan = mulai;
  for (;;) {
    const kandidat = `${indukSku}-V${String(urutan).padStart(2, "0")}`;
    const ada = await tx.produk.findUnique({ where: { sku: kandidat }, select: { id: true } });
    if (!ada) return { sku: kandidat, urutan };
    urutan += 1;
  }
}

const PRODUK_BULK_LOCK_KEY = "kasirku-produk-bulk-op";

async function tryAcquireBulkLock(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<Array<{ locked: boolean }>>`
    SELECT pg_try_advisory_xact_lock(hashtext(${PRODUK_BULK_LOCK_KEY})) AS locked
  `;
  if (!rows[0]?.locked) {
    throw new AppError("Sedang ada proses, coba lagi", 409, "BULK_PROCESS_BUSY");
  }
}

async function computeSnapshotHash(tx: Prisma.TransactionClient | typeof prisma) {
  const rows = await tx.produk.findMany({
    select: { id: true, updatedAt: true, dihapus: true, aktif: true },
    orderBy: { id: "asc" },
  });
  const payload = rows
    .map((r) => `${r.id}:${r.updatedAt.getTime()}:${r.dihapus ? 1 : 0}:${r.aktif ? 1 : 0}`)
    .join("|");
  return crypto.createHash("sha256").update(payload).digest("hex");
}

const importBatchOpSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    sku: z.string().trim().optional().nullable(),
    nama: z.string().trim().min(1),
    groupName: z.string().trim().optional().nullable(),
    variantName: z.string().trim().optional().nullable(),
    kategori: z.string().trim().min(1),
    satuanDasar: z.string().trim().min(1),
    barcode: z.string().trim().optional().nullable(),
    hargaBeli: z.number().int().nonnegative().default(0),
    hargaJual: z.number().int().positive(),
    stok: z.number().int().nonnegative().default(0),
    stokMin: z.number().int().nonnegative().default(5),
    satuanJual: z.array(satuanJualSchema).min(1),
  }),
  z.object({
    action: z.literal("update"),
    produkId: z.string().trim().min(1),
    nama: z.string().trim().min(1),
    kategori: z.string().trim().min(1),
    barcode: z.string().trim().optional().nullable(),
    hargaBeli: z.number().int().nonnegative(),
    hargaJual: z.number().int().positive(),
    stok: z.number().int().nonnegative().optional(),
    stokMin: z.number().int().nonnegative(),
    satuanId: z.string().trim().optional().nullable(),
    satuanNama: z.string().trim().min(1),
    isi: z.number().int().positive().default(1),
    updateStok: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("add_satuan"),
    produkId: z.string().trim().min(1),
    satuanNama: z.string().trim().min(1),
    isi: z.number().int().positive(),
    hargaJual: z.number().int().positive(),
    barcode: z.string().trim().optional().nullable(),
  }),
  z.object({
    action: z.literal("reactivate"),
    produkId: z.string().trim().min(1),
    nama: z.string().trim().min(1).optional(),
    kategori: z.string().trim().min(1).optional(),
    barcode: z.string().trim().optional().nullable(),
    hargaBeli: z.number().int().nonnegative().optional(),
    hargaJual: z.number().int().positive().optional(),
    stok: z.number().int().nonnegative().optional(),
    stokMin: z.number().int().nonnegative().optional(),
    updateStok: z.boolean().default(false),
  }),
]);

const importBatchSchema = z.object({
  snapshotHash: z.string().trim().min(1).optional(),
  operations: z.array(importBatchOpSchema).min(1).max(2000),
});

export async function produkRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // Metadata lengkap untuk pratinjau import (termasuk produk nonaktif/direset + snapshotHash).
  app.get("/import-meta", { preHandler: [authenticate] }, async (request, reply) => {
    assertPermission(request, PERMISSIONS.produkRead);
    const items = await prisma.produk.findMany({
      orderBy: [{ nama: "asc" }],
      include: {
        induk: { select: { id: true, nama: true } },
        satuanJual: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
        _count: { select: { varian: true } },
      },
    });
    const snapshotHash = await computeSnapshotHash(prisma);
    const kategoriSet = new Set<string>();
    for (const p of items) {
      if (p.kategori?.trim()) kategoriSet.add(p.kategori.trim());
    }
    return reply.send({
      ok: true,
      data: {
        snapshotHash,
        kategoriList: Array.from(kategoriSet).sort((a, b) => a.localeCompare(b, "id")),
        items: items.map((p) => ({
          id: p.id,
          sku: p.sku,
          nama: p.nama,
          atribut: p.atribut,
          indukId: p.indukId,
          indukNama: p.induk?.nama ?? null,
          kategori: p.kategori,
          barcode: p.barcode,
          satuan: p.satuan,
          hargaBeli: p.hargaBeli,
          hargaJual: p.hargaJual,
          stok: p.stok,
          stokMin: p.stokMin,
          aktif: p.aktif,
          dihapus: p.dihapus,
          isInduk: p._count.varian > 0,
          satuanJual: p.satuanJual.map((s) => ({
            id: s.id,
            nama: s.nama,
            faktorKonversi: s.faktorKonversi,
            hargaJual: s.hargaJual,
            barcode: s.barcode,
            isDasar: s.isDasar,
            aktif: s.aktif,
          })),
        })),
      },
    });
  });

  // Reset semua data produk (soft delete saja). Hanya OWNER atau ADMIN.
  app.post("/reset-all", { preHandler: [authenticate] }, async (request, reply) => {
    if (request.user.role !== "OWNER" && request.user.role !== "ADMIN") {
      throw new AppError(
        "Hanya Admin atau Pemilik yang dapat mereset data produk.",
        403,
        "FORBIDDEN_RESET"
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        await tryAcquireBulkLock(tx);
        const count = await tx.produk.count({ where: { dihapus: false } });
        if (count > 0) {
          await tx.produk.updateMany({
            where: { dihapus: false },
            data: { dihapus: true, aktif: false },
          });
        }
        await catatAudit(tx, {
          userId: request.user.id,
          aksi: "PRODUK_RESET_ALL",
          entitas: "Produk",
          entitasId: "ALL",
          detail: {
            jumlahProduk: count,
            dilakukanOleh: request.user.nama,
            waktu: new Date().toISOString(),
          },
        });
        return { jumlahProduk: count };
      },
      { maxWait: 10_000, timeout: 60_000 }
    );

    emitProdukUpdated({ id: "RESET_ALL" });
    return reply.send({ ok: true, data: result });
  });

  // Import massal atomik: semua berhasil atau semua batal.
  app.post("/import-batch", { preHandler: [authenticate] }, async (request, reply) => {
    assertPermission(request, PERMISSIONS.produkCreate);
    const body = importBatchSchema.parse(request.body);

    const hasil = await prisma.$transaction(
      async (tx) => {
        await tryAcquireBulkLock(tx);

        if (body.snapshotHash) {
          const currentHash = await computeSnapshotHash(tx);
          if (currentHash !== body.snapshotHash) {
            throw new AppError(
              "Data produk berubah setelah pratinjau. Silakan lakukan pratinjau ulang.",
              409,
              "STALE_PREVIEW"
            );
          }
        }

        const counts = { created: 0, updated: 0, addedSatuan: 0, reactivated: 0 };
        const indukByGroup = new Map<string, string>();

        for (const op of body.operations) {
          if (op.action === "create") {
            let indukId: string | null = null;
            if (op.groupName?.trim()) {
              const gKey = `${op.groupName.trim().toLowerCase()}::${op.kategori.trim().toLowerCase()}`;
              indukId = indukByGroup.get(gKey) ?? null;
              if (!indukId) {
                const existingInduk = await tx.produk.findFirst({
                  where: {
                    nama: { equals: op.groupName.trim(), mode: "insensitive" },
                    kategori: { equals: op.kategori.trim(), mode: "insensitive" },
                    indukId: null,
                    dihapus: false,
                  },
                  select: { id: true },
                });
                if (existingInduk) {
                  indukId = existingInduk.id;
                } else {
                  const indukSku = await skuUnik(tx);
                  const createdInduk = await tx.produk.create({
                    data: {
                      sku: indukSku,
                      nama: op.groupName.trim(),
                      kategori: op.kategori.trim(),
                      satuan: op.satuanDasar,
                      hargaBeli: 0,
                      hargaJual: 0,
                      stok: 0,
                      stokMin: 0,
                      aktif: true,
                    },
                    select: { id: true },
                  });
                  indukId = createdInduk.id;
                }
                indukByGroup.set(gKey, indukId);
              }
            }

            const skuCandidate = op.sku?.trim() || undefined;
            const skuFinal = skuCandidate
              ? (await tx.produk.findUnique({ where: { sku: skuCandidate }, select: { id: true } }))
                ? await skuUnik(tx)
                : skuCandidate
              : await skuUnik(tx);

            const satuan = normalisasiSatuanJual(
              op.satuanJual.length
                ? op.satuanJual
                : [
                    isDasarFallback({
                      satuan: op.satuanDasar,
                      hargaJual: op.hargaJual,
                      barcode: op.barcode ?? null,
                    }),
                  ]
            );
            await pastikanBarcodeUnik(tx, satuan.map((s) => s.barcode));
            const base = satuan.find((s) => s.isDasar) ?? satuan[0];
            const created = await tx.produk.create({
              data: {
                sku: skuFinal,
                barcode: base.barcode,
                nama: op.nama,
                atribut: op.variantName?.trim() || null,
                indukId,
                kategori: op.kategori.trim(),
                satuan: base.nama,
                hargaBeli: op.hargaBeli,
                hargaJual: base.hargaJual,
                stok: op.stok,
                stokMin: op.stokMin,
                aktif: true,
                dihapus: false,
              },
              select: { id: true },
            });
            await simpanSatuanJual(tx, created.id, satuan);
            counts.created += 1;
          } else if (op.action === "update") {
            const existing = await tx.produk.findUnique({
              where: { id: op.produkId },
              include: { satuanJual: true },
            });
            if (!existing) throw new NotFoundError(`Produk ${op.nama} tidak ditemukan.`);

            if (op.isi <= 1) {
              if (op.barcode !== undefined) {
                await pastikanBarcodeUnik(tx, [op.barcode], { produkId: existing.id });
              }
              await tx.produk.update({
                where: { id: existing.id },
                data: {
                  nama: op.nama,
                  kategori: op.kategori.trim(),
                  barcode: op.barcode !== undefined ? op.barcode?.trim() || null : existing.barcode,
                  hargaBeli: op.hargaBeli,
                  hargaJual: op.hargaJual,
                  stokMin: op.stokMin,
                  ...(op.updateStok && op.stok !== undefined ? { stok: op.stok } : {}),
                },
              });
              const baseUnit = existing.satuanJual.find((u) => u.isDasar);
              if (baseUnit) {
                await tx.produkSatuan.update({
                  where: { id: baseUnit.id },
                  data: {
                    nama: op.satuanNama,
                    hargaJual: op.hargaJual,
                    barcode: op.barcode !== undefined ? op.barcode?.trim() || null : baseUnit.barcode,
                  },
                });
              }
            } else {
              if (op.barcode !== undefined) {
                await pastikanBarcodeUnik(tx, [op.barcode], { produkId: existing.id });
              }
              if (op.satuanId) {
                await tx.produkSatuan.update({
                  where: { id: op.satuanId },
                  data: {
                    nama: op.satuanNama,
                    faktorKonversi: op.isi,
                    hargaJual: op.hargaJual,
                    barcode: op.barcode?.trim() || null,
                  },
                });
              }
              await tx.produk.update({
                where: { id: existing.id },
                data: {
                  kategori: op.kategori.trim(),
                  stokMin: op.stokMin,
                  ...(op.updateStok && op.stok !== undefined ? { stok: op.stok } : {}),
                },
              });
            }
            counts.updated += 1;
          } else if (op.action === "add_satuan") {
            const existing = await tx.produk.findUnique({
              where: { id: op.produkId },
              include: { satuanJual: true },
            });
            if (!existing) throw new NotFoundError("Produk tidak ditemukan.");
            const cleanBarcode = op.barcode?.trim() || null;
            if (cleanBarcode) {
              await pastikanBarcodeUnik(tx, [cleanBarcode], { produkId: existing.id });
            }
            await tx.produkSatuan.create({
              data: {
                produkId: existing.id,
                nama: op.satuanNama,
                faktorKonversi: op.isi,
                hargaJual: op.hargaJual,
                barcode: cleanBarcode,
                isDasar: op.isi === 1 && !existing.satuanJual.some((u) => u.isDasar),
                aktif: true,
                urutan: existing.satuanJual.length,
              },
            });
            counts.addedSatuan += 1;
          } else if (op.action === "reactivate") {
            const existing = await tx.produk.findUnique({ where: { id: op.produkId } });
            if (!existing) throw new NotFoundError("Produk tidak ditemukan.");
            const cleanBarcode =
              op.barcode !== undefined ? op.barcode?.trim() || null : existing.barcode;
            if (cleanBarcode) {
              await pastikanBarcodeUnik(tx, [cleanBarcode], { produkId: existing.id });
            }
            await tx.produk.update({
              where: { id: existing.id },
              data: {
                aktif: true,
                dihapus: false,
                ...(op.nama ? { nama: op.nama } : {}),
                ...(op.kategori ? { kategori: op.kategori.trim() } : {}),
                barcode: cleanBarcode,
                ...(op.hargaBeli !== undefined ? { hargaBeli: op.hargaBeli } : {}),
                ...(op.hargaJual !== undefined ? { hargaJual: op.hargaJual } : {}),
                ...(op.stokMin !== undefined ? { stokMin: op.stokMin } : {}),
                ...(op.updateStok && op.stok !== undefined ? { stok: op.stok } : {}),
              },
            });
            counts.reactivated += 1;
          }
        }

        const nextSnapshotHash = await computeSnapshotHash(tx);

        await catatAudit(tx, {
          userId: request.user.id,
          aksi: "PRODUK_IMPORT_BATCH",
          entitas: "Produk",
          entitasId: "BATCH",
          detail: counts,
        });

        return { ...counts, snapshotHash: nextSnapshotHash };
      },
      { maxWait: 10_000, timeout: 60_000 }
    );

    emitProdukUpdated({ id: "IMPORT_BATCH" });
    return reply.send({ ok: true, data: hasil });
  });

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.produkRead)] }, async (request, reply) => {
    const { search, kategori, status } = request.query as {
      search?: string;
      kategori?: string;
      status?: "aktif" | "nonaktif" | "semua";
    };
    const aktifFilter =
      status === "semua"
        ? undefined
        : status === "nonaktif"
          ? false
          : true;

    const items = await prisma.produk.findMany({
      where: {
        indukId: null,
        dihapus: false,
        ...(aktifFilter !== undefined ? { aktif: aktifFilter } : {}),
        ...(kategori ? { kategori } : {}),
        ...(search
          ? {
              OR: [
                { nama: { contains: search, mode: "insensitive" } },
                { sku: { contains: search, mode: "insensitive" } },
                { barcode: { contains: search, mode: "insensitive" } },
                {
                  varian: {
                    some: {
                      dihapus: false,
                      OR: [
                        { nama: { contains: search, mode: "insensitive" } },
                        { sku: { contains: search, mode: "insensitive" } },
                        { barcode: { contains: search, mode: "insensitive" } },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: produkInclude,
      orderBy: { nama: "asc" },
    });
    return reply.send({ ok: true, data: items });
  });

  // Pencarian produk untuk autocomplete kasir/kasbon: stok selalu satuan dasar.
  app.get(
    "/cari",
    { preHandler: [requirePermissions(PERMISSIONS.produkRead)] },
    async (request, reply) => {
      const { q } = request.query as { q?: string };
      const kata = q?.trim();
      const items = await prisma.produk.findMany({
        where: {
          aktif: true,
          dihapus: false,
          ...(kata
            ? {
                OR: [
                  { nama: { contains: kata, mode: "insensitive" } },
                  { sku: { contains: kata, mode: "insensitive" } },
                  { barcode: { contains: kata, mode: "insensitive" } },
                  {
                    satuanJual: {
                      some: {
                        aktif: true,
                        OR: [
                          { nama: { contains: kata, mode: "insensitive" } },
                          { barcode: { contains: kata, mode: "insensitive" } },
                        ],
                      },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          satuanJual: {
            where: { aktif: true },
            orderBy: [{ urutan: "asc" }, { createdAt: "asc" }],
          },
        },
        orderBy: { nama: "asc" },
        take: 20,
      });
      return reply.send({ ok: true, data: items });
    }
  );

  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.produkCreate)] }, async (request, reply) => {
    const body = createProdukSchema.parse(request.body);

    const created = await prisma.$transaction(async (tx) => {
      const sku = await skuUnik(tx, body.sku);

      // Produk induk: harga/stok milik tiap varian.
      if (body.varian && body.varian.length > 0) {
        const indukDraft = {
          sku,
          nama: body.nama,
          merek: body.merek ?? null,
          foto: body.foto ?? null,
          kategori: body.kategori,
          satuan: body.satuan,
          hargaBeli: 0,
          hargaJual: 0,
          stok: 0,
          stokMin: body.stokMin,
        };
        const varianSiap = body.varian.map((v) =>
          siapkanVarian(v, {
            nama: body.nama,
            kategori: body.kategori,
            satuan: body.satuan,
            merek: body.merek,
            foto: body.foto,
          })
        );
        await pastikanBarcodeUnik(
          tx,
          varianSiap.flatMap((v) => v.satuanJual.map((s) => s.barcode))
        );

        const induk = await tx.produk.create({ data: indukDraft });
        let urutanVarian = 1;
        for (const v of varianSiap) {
          const next = await skuVarianUnik(tx, induk.sku, urutanVarian);
          urutanVarian = next.urutan + 1;
          const anak = await tx.produk.create({
            data: {
              sku: next.sku,
              nama: v.nama,
              atribut: v.atribut,
              indukId: induk.id,
              barcode: v.barcode,
              kategori: v.kategori,
              merek: v.merek,
              foto: v.foto,
              satuan: v.satuan,
              hargaBeli: v.hargaBeli,
              hargaJual: v.hargaJual,
              stok: 0,
              stokMin: v.stokMin,
            },
          });
          await simpanSatuanJual(tx, anak.id, v.satuanJual);
          if (v.stok !== 0) {
            await ubahStok(tx, {
              produkId: anak.id,
              tipe: "AWAL",
              qtyDasar: v.stok,
              referensiTipe: "Produk",
              referensiId: null,
              keterangan: "Saldo awal produk",
            });
          }
        }
        const hasil = await tx.produk.findUniqueOrThrow({ where: { id: induk.id }, include: produkInclude });
        await catatAudit(tx, {
          userId: request.user.id,
          aksi: "PRODUK_DITAMBAH",
          entitas: "Produk",
          entitasId: induk.id,
          detail: { nama: induk.nama, sku: induk.sku, jumlahVarian: body.varian.length },
        });
        return hasil;
      }

      const satuan = normalisasiSatuanJual(
        body.satuanJual?.length
          ? body.satuanJual
          : [
              isDasarFallback({
                satuan: body.satuan,
                hargaJual: body.hargaJual,
                barcode: body.barcode,
              }),
            ]
      );
      const base = satuan.find((s) => s.isDasar)!;
      await pastikanBarcodeUnik(tx, satuan.map((s) => s.barcode));

      const produk = await tx.produk.create({
        data: {
          sku,
          barcode: base.barcode,
          nama: body.nama,
          merek: body.merek ?? null,
          foto: body.foto ?? null,
          kategori: body.kategori,
          satuan: base.nama,
          hargaBeli: body.hargaBeli,
          hargaJual: base.hargaJual,
          stok: 0,
          stokMin: body.stokMin,
        },
      });
      await simpanSatuanJual(tx, produk.id, satuan);
      if (body.stok !== 0) {
        await ubahStok(tx, {
          produkId: produk.id,
          tipe: "AWAL",
          qtyDasar: body.stok,
          referensiTipe: "Produk",
          referensiId: null,
          keterangan: "Saldo awal produk",
        });
      }
      const hasil = await tx.produk.findUniqueOrThrow({ where: { id: produk.id }, include: produkInclude });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "PRODUK_DITAMBAH",
        entitas: "Produk",
        entitasId: produk.id,
        detail: {
          nama: produk.nama,
          sku: produk.sku,
          kategori: produk.kategori,
          hargaBeli: produk.hargaBeli,
          hargaJual: produk.hargaJual,
        },
      });
      return hasil;
    }, { maxWait: 10_000, timeout: 30_000 });

    emitProdukUpdated({ id: created.id });
    return reply.status(201).send({ ok: true, data: created });
  });

  app.post("/:indukId/varian", { preHandler: [requirePermissions(PERMISSIONS.produkCreate)] }, async (request, reply) => {
    const { indukId } = request.params as { indukId: string };
    const body = tambahVarianSchema.parse(request.body);

    const result = await prisma.$transaction(async (tx) => {
      const induk = await tx.produk.findUnique({ where: { id: indukId } });
      if (!induk) throw new NotFoundError("Produk tidak ditemukan");

      const varianSiap = body.varian.map((v) =>
        siapkanVarian(v, {
          nama: induk.nama,
          kategori: induk.kategori,
          satuan: induk.satuan,
          merek: induk.merek,
          foto: induk.foto,
        })
      );
      await pastikanBarcodeUnik(
        tx,
        varianSiap.flatMap((v) => v.satuanJual.map((s) => s.barcode))
      );

      const jumlahLama = await tx.produk.count({ where: { indukId: induk.id } });
      let urutan = jumlahLama + 1;
      for (const v of varianSiap) {
        const next = await skuVarianUnik(tx, induk.sku, urutan);
        urutan = next.urutan + 1;
        const anak = await tx.produk.create({
          data: {
            sku: next.sku,
            nama: v.nama,
            atribut: v.atribut,
            indukId: induk.id,
            barcode: v.barcode,
            kategori: v.kategori,
            merek: v.merek,
            foto: v.foto,
            satuan: v.satuan,
            hargaBeli: v.hargaBeli,
            hargaJual: v.hargaJual,
            stok: 0,
            stokMin: v.stokMin,
          },
        });
        await simpanSatuanJual(tx, anak.id, v.satuanJual);
        if (v.stok !== 0) {
          await ubahStok(tx, {
            produkId: anak.id,
            tipe: "AWAL",
            qtyDasar: v.stok,
            referensiTipe: "Produk",
            referensiId: anak.id,
            keterangan: "Saldo awal varian",
          });
        }
      }

      // Induk yang sebelumnya produk tunggal kini hanya menjadi pengelompokan.
      if (jumlahLama === 0) {
        if (induk.stok !== 0) {
          await ubahStok(tx, {
            produkId: induk.id,
            tipe: "OPNAME",
            qtyDasar: -induk.stok,
            referensiTipe: "Produk",
            referensiId: induk.id,
            keterangan: "Produk diubah menjadi induk varian",
          });
        }
        await tx.produk.update({
          where: { id: induk.id },
          data: { hargaJual: 0, hargaBeli: 0 },
        });
      }

      const hasil = await tx.produk.findUniqueOrThrow({ where: { id: induk.id }, include: produkInclude });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "PRODUK_VARIAN_DITAMBAH",
        entitas: "Produk",
        entitasId: induk.id,
        detail: { nama: induk.nama, jumlahVarianBaru: body.varian.length },
      });
      return hasil;
    }, { maxWait: 10_000, timeout: 30_000 });

    emitProdukUpdated({ id: result.id });
    return reply.status(201).send({ ok: true, data: result });
  });

  app.patch("/:id", { preHandler: [requirePermissions(PERMISSIONS.produkUpdate)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = updateProdukSchema.parse(request.body);
    if (body.aktif !== undefined) {
      assertPermission(request, PERMISSIONS.produkActivate);
    }
    if (body.stok !== undefined) {
      assertPermission(request, PERMISSIONS.stokUpdate);
    }
    if (
      body.hargaJual !== undefined ||
      body.hargaBeli !== undefined ||
      body.satuanJual !== undefined
    ) {
      assertPermission(request, PERMISSIONS.hargaUpdate);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.produk.findUnique({
        where: { id },
        include: { satuanJual: true, _count: { select: { varian: true } } },
      });
      if (!existing) throw new NotFoundError("Produk tidak ditemukan");

      const { varian: _varian, satuanJual: inputSatuan, stok: inputStok, ...rest } = body;
      const data: Prisma.ProdukUncheckedUpdateInput = {
        ...(rest as Prisma.ProdukUncheckedUpdateInput),
      };
      if (typeof rest.merek === "string" || rest.merek === null) {
        data.merek = rest.merek;
      }
      if (existing.indukId && body.nama !== undefined && body.atribut === undefined) {
        const induk = await tx.produk.findUnique({
          where: { id: existing.indukId },
          select: { nama: true },
        });
        const namaBaru = body.nama.trim();
        if (induk && namaBaru.toLowerCase().startsWith(induk.nama.toLowerCase())) {
          const sisa = namaBaru.slice(induk.nama.length).trim();
          if (sisa) data.atribut = sisa;
        } else if (namaBaru) {
          data.atribut = namaBaru;
        }
      }

      let units: NormalizedSatuan[] | null = null;
      if (inputSatuan) {
        units = normalisasiSatuanJual(inputSatuan);
        const base = units.find((s) => s.isDasar)!;
        await pastikanBarcodeUnik(tx, units.map((s) => s.barcode), {
          produkId: id,
        });
        data.satuan = base.nama;
        data.hargaJual = base.hargaJual;
        data.barcode = base.barcode;
      } else {
        // Perubahan cepat lewat field produk: jaga agar baris satuan dasar tetap selaras.
        const base = existing.satuanJual.find((s) => s.isDasar);
        if (base) {
          const patch: Prisma.ProdukSatuanUncheckedUpdateInput = {};
          if (body.satuan !== undefined) patch.nama = body.satuan;
          if (body.hargaJual !== undefined) patch.hargaJual = body.hargaJual;
          if (body.barcode !== undefined) {
            await pastikanBarcodeUnik(tx, [body.barcode], { produkId: id });
            patch.barcode = body.barcode?.trim() || null;
          }
          if (Object.keys(patch).length > 0) {
            await tx.produkSatuan.update({ where: { id: base.id }, data: patch });
          }
        }
      }

      if (body.aktif === false) {
        const targetIds = existing._count.varian > 0 ? await tx.produk.findMany({
          where: { indukId: id },
          select: { id: true },
        }) : [];
        if (targetIds.length > 0) {
          await tx.produk.updateMany({
            where: { id: { in: targetIds.map((t) => t.id) } },
            data: { aktif: false },
          });
        }
      }
      if (body.aktif === true) {
        // Saat induk diaktifkan kembali, variannya ikut aktif.
        if (existing._count.varian > 0) {
          await tx.produk.updateMany({ where: { indukId: id }, data: { aktif: true } });
        }
      }

      if (units) {
        await simpanSatuanJual(tx, id, units);
      }

      const result = await tx.produk.update({
        where: { id },
        data,
        include: produkInclude,
      });

      if (typeof inputStok === "number" && inputStok !== existing.stok) {
        await ubahStok(tx, {
          produkId: id,
          tipe: "OPNAME",
          qtyDasar: inputStok - existing.stok,
          referensiTipe: "Produk",
          referensiId: id,
          keterangan: `Penyesuaian stok ${existing.nama} lewat edit produk`,
        });
      }

      // Edit produk juga bisa mengubah harga: catat riwayat per satuan yang berubah.
      const hargaBeliBaru = body.hargaBeli ?? existing.hargaBeli;
      if (units) {
        const lamaById = new Map(existing.satuanJual.map((u) => [u.id, u]));
        const berubah = units.flatMap((u) => {
          if (!u.id) return [];
          const lama = lamaById.get(u.id);
          if (!lama || lama.hargaJual === u.hargaJual) return [];
          return [{ lama: lama.hargaJual, baru: u.hargaJual, namaSatuan: u.nama }];
        });
        if (berubah.length > 0) {
          for (let i = 0; i < berubah.length; i += 1) {
            const u = berubah[i];
            await catatRiwayatHarga(tx, {
              produk: existing,
              hargaJualLama: u.lama,
              hargaJualBaru: u.baru,
              namaSatuan: u.namaSatuan,
              ...(i === 0
                ? { hargaBeliLama: existing.hargaBeli, hargaBeliBaru }
                : {}),
              userId: request.user.id,
            });
          }
        } else {
          await catatRiwayatHarga(tx, {
            produk: existing,
            hargaJualBaru: result.hargaJual,
            hargaBeliLama: existing.hargaBeli,
            hargaBeliBaru,
            userId: request.user.id,
          });
        }
      } else {
        await catatRiwayatHarga(tx, {
          produk: existing,
          hargaJualBaru: result.hargaJual,
          hargaBeliLama: existing.hargaBeli,
          hargaBeliBaru,
          userId: request.user.id,
        });
      }

      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "PRODUK_DIUBAH",
        entitas: "Produk",
        entitasId: id,
        detail: {
          nama: existing.nama,
          perubahan: Object.keys(body),
          ...(body.hargaJual !== undefined
            ? { hargaJualLama: existing.hargaJual, hargaJualBaru: result.hargaJual }
            : {}),
          ...(body.hargaBeli !== undefined
            ? { hargaBeliLama: existing.hargaBeli, hargaBeliBaru: result.hargaBeli }
            : {}),
        },
      });
      return result;
    }, { maxWait: 10_000, timeout: 30_000 });

    emitProdukUpdated({ id: updated.id });
    return reply.send({ ok: true, data: updated });
  });

  // ---- Satuan konversi per produk ----
  app.get(
    "/:produkId/satuan",
    { preHandler: [requirePermissions(PERMISSIONS.produkRead)] },
    async (request, reply) => {
      const { produkId } = request.params as { produkId: string };
      const produk = await prisma.produk.findUnique({
        where: { id: produkId },
        select: { id: true },
      });
      if (!produk) throw new NotFoundError("Produk tidak ditemukan");
      const data = await prisma.produkSatuan.findMany({
        where: { produkId },
        orderBy: [{ urutan: "asc" }, { createdAt: "asc" }],
      });
      return reply.send({ ok: true, data });
    }
  );

  app.post(
    "/:produkId/satuan",
    { preHandler: [requirePermissions(PERMISSIONS.produkUpdate)] },
    async (request, reply) => {
      const { produkId } = request.params as { produkId: string };
      const body = satuanCreateSchema.parse(request.body);
      if (body.hargaJual !== undefined) assertPermission(request, PERMISSIONS.hargaUpdate);

      const created = await prisma.$transaction(async (tx) => {
        const produk = await tx.produk.findUnique({
          where: { id: produkId },
          include: { satuanJual: true },
        });
        if (!produk) throw new NotFoundError("Produk tidak ditemukan");

        const nama = body.nama.trim();
        if (
          produk.satuanJual.some(
            (u) => u.nama.toLowerCase() === nama.toLowerCase()
          )
        ) {
          throw new AppError(
            `Satuan "${nama}" sudah ada untuk produk ini.`,
            409,
            "SATUAN_GANDA"
          );
        }

        const adaDasar = produk.satuanJual.some((u) => u.isDasar);
        const isDasar = body.isDasar === true || !adaDasar;
        const faktorKonversi = isDasar ? 1 : body.faktorKonversi;
        if (!isDasar && faktorKonversi <= 0) {
          throw new AppError(
            "Faktor konversi harus lebih dari 0.",
            400,
            "FAKTOR_TIDAK_VALID"
          );
        }

        const barcode = body.barcode?.trim() || null;
        await pastikanBarcodeUnik(tx, [barcode], { produkId });

        if (isDasar) {
          await tx.produkSatuan.updateMany({
            where: { produkId },
            data: { isDasar: false },
          });
        }

        const unit = await tx.produkSatuan.create({
          data: {
            produkId,
            nama,
            faktorKonversi,
            hargaJual: body.hargaJual,
            barcode,
            isDasar,
            aktif: body.aktif ?? true,
            urutan: body.urutan ?? produk.satuanJual.length,
          },
        });

        if (isDasar) {
          await tx.produk.update({
            where: { id: produkId },
            data: {
              satuan: unit.nama,
              hargaJual: unit.hargaJual,
              barcode: unit.barcode,
            },
          });
        }
        return unit;
      });

      emitProdukUpdated({ id: produkId });
      return reply.status(201).send({ ok: true, data: created });
    }
  );

  app.patch(
    "/:produkId/satuan/:satuanId",
    { preHandler: [requirePermissions(PERMISSIONS.produkUpdate)] },
    async (request, reply) => {
      const { produkId, satuanId } = request.params as {
        produkId: string;
        satuanId: string;
      };
      const body = satuanUpdateSchema.parse(request.body);
      if (body.hargaJual !== undefined) assertPermission(request, PERMISSIONS.hargaUpdate);

      const updated = await prisma.$transaction(async (tx) => {
        const produk = await tx.produk.findUnique({
          where: { id: produkId },
          include: { satuanJual: true },
        });
        if (!produk) throw new NotFoundError("Produk tidak ditemukan");
        const unit = produk.satuanJual.find((u) => u.id === satuanId);
        if (!unit) throw new NotFoundError("Satuan tidak ditemukan pada produk ini");

        const nama = body.nama?.trim() ?? unit.nama;
        if (
          produk.satuanJual.some(
            (u) =>
              u.id !== satuanId && u.nama.toLowerCase() === nama.toLowerCase()
          )
        ) {
          throw new AppError(
            `Satuan "${nama}" sudah ada untuk produk ini.`,
            409,
            "SATUAN_GANDA"
          );
        }

        if (unit.isDasar && body.isDasar === false) {
          throw new AppError(
            "Satuan dasar tidak dapat diubah menjadi non-dasar tanpa pengganti.",
            422,
            "SATUAN_DASAR_WAJIB"
          );
        }
        if (unit.isDasar && body.faktorKonversi !== undefined && body.faktorKonversi !== 1) {
          throw new AppError(
            "Satuan dasar harus memiliki faktor konversi 1.",
            422,
            "FAKTOR_TIDAK_VALID"
          );
        }

        const jadikanDasar = body.isDasar === true && !unit.isDasar;
        const isDasar = unit.isDasar || jadikanDasar;
        const faktorKonversi = isDasar
          ? 1
          : body.faktorKonversi ?? unit.faktorKonversi;
        if (faktorKonversi <= 0) {
          throw new AppError(
            "Faktor konversi harus lebih dari 0.",
            400,
            "FAKTOR_TIDAK_VALID"
          );
        }

        let barcode = unit.barcode;
        if (body.barcode !== undefined) {
          barcode = body.barcode?.trim() || null;
          if (
            barcode &&
            produk.satuanJual.some(
              (u) => u.id !== satuanId && u.barcode === barcode
            )
          ) {
            throw new AppError(
              `Barcode ${barcode} sudah dipakai produk lain.`,
              409,
              "BARCODE_DUPLIKAT"
            );
          }
          await pastikanBarcodeUnik(tx, [barcode], { produkId });
        }

        if (jadikanDasar) {
          await tx.produkSatuan.updateMany({
            where: { produkId, id: { not: satuanId } },
            data: { isDasar: false },
          });
        }

        const result = await tx.produkSatuan.update({
          where: { id: satuanId },
          data: {
            nama,
            faktorKonversi,
            ...(body.hargaJual !== undefined ? { hargaJual: body.hargaJual } : {}),
            barcode,
            isDasar,
            ...(body.aktif !== undefined ? { aktif: body.aktif } : {}),
            ...(body.urutan !== undefined ? { urutan: body.urutan } : {}),
          },
        });

        if (isDasar) {
          await tx.produk.update({
            where: { id: produkId },
            data: {
              satuan: result.nama,
              hargaJual: result.hargaJual,
              barcode: result.barcode,
            },
          });
        }
        return result;
      });

      emitProdukUpdated({ id: produkId });
      return reply.send({ ok: true, data: updated });
    }
  );

  app.delete(
    "/:produkId/satuan/:satuanId",
    { preHandler: [requirePermissions(PERMISSIONS.produkUpdate)] },
    async (request, reply) => {
      const { produkId, satuanId } = request.params as {
        produkId: string;
        satuanId: string;
      };

      const result = await prisma.$transaction(async (tx) => {
        const unit = await tx.produkSatuan.findFirst({
          where: { id: satuanId, produkId },
        });
        if (!unit) throw new NotFoundError("Satuan tidak ditemukan pada produk ini");
        if (unit.isDasar) {
          throw new AppError(
            "Satuan dasar tidak dapat dihapus tanpa pengganti.",
            422,
            "SATUAN_DASAR_WAJIB"
          );
        }

        const [dipakaiTransaksi, dipakaiKasbon] = await Promise.all([
          tx.transaksiItem.count({ where: { satuanJualId: satuanId } }),
          tx.piutangItem.count({ where: { satuanJualId: satuanId } }),
        ]);
        if (dipakaiTransaksi + dipakaiKasbon > 0) {
          const dinonaktifkan = await tx.produkSatuan.update({
            where: { id: satuanId },
            data: { aktif: false },
          });
          return { ...dinonaktifkan, dinonaktifkan: true };
        }

        await tx.produkSatuan.delete({ where: { id: satuanId } });
        return { id: unit.id, dihapus: true };
      });

      emitProdukUpdated({ id: produkId });
      return reply.send({ ok: true, data: result });
    }
  );

  app.delete("/:id", { preHandler: [requirePermissions(PERMISSIONS.produkDelete)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.produk.findUnique({
      where: { id },
      include: { _count: { select: { varian: true } } },
    });
    if (!existing || existing.dihapus) throw new NotFoundError("Produk tidak ditemukan");

    const varianIds =
      existing._count.varian > 0
        ? (
            await prisma.produk.findMany({
              where: { indukId: id },
              select: { id: true },
            })
          ).map((v) => v.id)
        : [];
    const targetIds = [id, ...varianIds];

    const [jumlahItemTransaksi, jumlahItemPiutang] = await Promise.all([
      prisma.transaksiItem.count({ where: { produkId: { in: targetIds } } }),
      prisma.piutangItem.count({ where: { produkId: { in: targetIds } } }),
    ]);
    const punyaRiwayat = jumlahItemTransaksi > 0 || jumlahItemPiutang > 0;

    await prisma.$transaction(async (tx) => {
      if (punyaRiwayat) {
        // Produk dengan riwayat transaksi/piutang: hapus logis agar riwayat tetap utuh.
        await tx.produk.updateMany({
          where: { id: { in: targetIds } },
          data: { aktif: false, dihapus: true },
        });
        return;
      }

      // Belum pernah dipakai: hapus permanen beserta varian dan satuannya.
      if (varianIds.length > 0) {
        await tx.produkSatuan.deleteMany({ where: { produkId: { in: varianIds } } });
        await tx.produk.deleteMany({ where: { id: { in: varianIds } } });
      }
      await tx.produkSatuan.deleteMany({ where: { produkId: id } });
      await tx.produk.delete({ where: { id } });
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user.id,
        aksi: "PRODUK_DIHAPUS",
        entitas: "Produk",
        entitasId: id,
        detail: {
          nama: existing.nama,
          sku: existing.sku,
          dihapusPermanen: !punyaRiwayat,
          ikutVarian: varianIds.length,
        },
      },
    });

    emitProdukUpdated({ id });
    return reply.send({ ok: true, data: { dihapusPermanen: !punyaRiwayat } });
  });
}
