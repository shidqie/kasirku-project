import { FastifyInstance, FastifyRequest } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { DEFAULT_LIMIT_PIUTANG } from "../../config/constants.js";
import { TELEPON_REGEX, normalizeTelepon, teleponVariants } from "../../shared/phone.js";
import { catatAudit } from "../../shared/audit.js";
import { nomorBerikutnya, pad } from "../../shared/urutan.js";
import { AppError } from "../../shared/errors.js";

// Kolom limitPiutang bertipe Int (32-bit, maks 2.147.483.647).
// Harus sama dengan LIMIT_MAX di frontend (features/pelanggan/schemas.ts).
const LIMIT_MAX = 2_000_000_000;

// ---- Field schema (dipakai bersama oleh create & update) ----
const namaSchema = z
  .string()
  .trim()
  .min(1, "Nama pelanggan wajib diisi.")
  .max(100, "Nama maksimal 100 karakter.");

const teleponSchema = z
  .string()
  .transform(normalizeTelepon)
  .superRefine((v, ctx) => {
    if (!v) ctx.addIssue({ code: "custom", message: "Nomor HP wajib diisi." });
    else if (!TELEPON_REGEX.test(v))
      ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid. Harus diawali 8 dan 9–12 digit." });
  });

// nullish: frontend boleh mengirim null / tidak mengirim sama sekali.
const alamatSchema = z.string().trim().max(255, "Alamat maksimal 255 karakter.").nullish();
const catatanSchema = z.string().trim().max(500, "Catatan maksimal 500 karakter.").nullish();

const limitSchema = z
  .number()
  .int("Limit harus bilangan bulat.")
  .min(0, "Limit tidak boleh negatif.")
  .max(LIMIT_MAX, "Limit terlalu besar.");

// ---- Anggota pelanggan ----
const anggotaItemSchema = z.object({
  id: z.string().optional(),
  nama: z
    .string()
    .trim()
    .min(1, "Nama anggota wajib diisi.")
    .max(100, "Nama anggota maksimal 100 karakter."),
});

const anggotaListSchema = z.array(anggotaItemSchema);

/** Tolak nama anggota duplikat (case-insensitive) sebelum menyentuh DB. */
function validasiAnggotaUnik(anggota: { nama: string }[]) {
  const terlihat = new Set<string>();
  for (const a of anggota) {
    const kunci = a.nama.toLowerCase();
    if (terlihat.has(kunci)) {
      throw new AppError(
        `Nama anggota "${a.nama}" muncul lebih dari sekali.`,
        400,
        "ANGGOTA_DUPLIKAT"
      );
    }
    terlihat.add(kunci);
  }
}

/**
 * Sinkronkan daftar anggota: tambah, ubah, dan hapus yang tidak dikirim.
 * Dipanggil di dalam transaksi yang sama dengan create/update pelanggan.
 */
async function sinkronAnggota(
  tx: Prisma.TransactionClient,
  pelangganId: string,
  anggota: { id?: string; nama: string }[]
) {
  validasiAnggotaUnik(anggota);
  const existing = await tx.pelangganAnggota.findMany({ where: { pelangganId } });
  const byId = new Map(existing.map((a) => [a.id, a]));

  for (const a of anggota) {
    if (a.id && !byId.has(a.id)) {
      throw new AppError(
        "Anggota yang diubah tidak ditemukan pada pelanggan ini.",
        400,
        "ANGGOTA_INVALID"
      );
    }
  }

  const incomingIds = new Set(anggota.flatMap((a) => (a.id ? [a.id] : [])));
  for (const a of anggota) {
    if (a.id) {
      await tx.pelangganAnggota.update({ where: { id: a.id }, data: { nama: a.nama } });
    } else {
      await tx.pelangganAnggota.create({ data: { pelangganId, nama: a.nama } });
    }
  }

  const akanDihapus = existing.filter((a) => !incomingIds.has(a.id));
  if (akanDihapus.length > 0) {
    await tx.pelangganAnggota.deleteMany({
      where: { id: { in: akanDihapus.map((a) => a.id) } },
    });
  }
}

const createPelangganSchema = z.object({
  nama: namaSchema,
  telepon: teleponSchema,
  alamat: alamatSchema,
  limitPiutang: limitSchema.default(DEFAULT_LIMIT_PIUTANG),
  catatan: catatanSchema,
  anggota: anggotaListSchema.default([]),
});

// Dibuat terpisah (bukan .partial()) supaya limitPiutang TIDAK ikut
// ter-reset ke DEFAULT_LIMIT_PIUTANG saat field itu tidak dikirim.
const updatePelangganSchema = z.object({
  nama: namaSchema.optional(),
  telepon: teleponSchema.optional(),
  alamat: alamatSchema,
  limitPiutang: limitSchema.optional(),
  catatan: catatanSchema,
  // Tidak dikirim = daftar anggota tidak diubah.
  anggota: anggotaListSchema.optional(),
});

export async function pelangganRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", async (request, reply) => {
    const { search } = request.query as { search?: string };

    // Ambil data pelanggan dengan count transaksi PAID via include
    const pelanggans = await prisma.pelanggan.findMany({
      where: search
        ? {
            OR: [
              { nama: { contains: search, mode: "insensitive" } },
              { telepon: { contains: search, mode: "insensitive" } },
              ...teleponVariants(search).map((t) => ({ telepon: { contains: t } })),
            ],
          }
        : undefined,
      orderBy: { nama: "asc" },
      include: {
        anggota: { orderBy: { createdAt: "asc" } },
        _count: {
          select: {
            transaksi: { where: { paymentStatus: "PAID" } },
            piutang: { where: { status: "BELUM_LUNAS" } },
          },
        },
      },
    });

    // Aggregate total belanja (subtotal transaksi PAID) per pelanggan
    const pelangganIds = pelanggans.map((p) => p.id as string);

    const totalBelanjaMap: Record<string, number> = {};
    if (pelangganIds.length > 0) {
      const totalBelanjaResult = await prisma.transaksi.groupBy({
        by: ["pelangganId"],
        where: {
          pelangganId: { in: pelangganIds },
          paymentStatus: "PAID",
        },
        _sum: { subtotal: true },
      });
      for (const group of totalBelanjaResult) {
        const id = group.pelangganId as string;
        if (id) {
          totalBelanjaMap[id] = group._sum.subtotal ?? 0;
        }
      }
    }

    // Aggregate total piutang (total piutang BELUM LUNAS) per pelanggan
    const totalPiutangMap: Record<string, number> = {};
    if (pelangganIds.length > 0) {
      const totalPiutangResult = await prisma.piutang.groupBy({
        by: ["pelangganId"],
        where: {
          pelangganId: { in: pelangganIds },
          status: "BELUM_LUNAS",
        },
        _sum: { total: true },
      });
      for (const group of totalPiutangResult) {
        const id = group.pelangganId as string;
        if (id) {
          totalPiutangMap[id] = group._sum.total ?? 0;
        }
      }
    }

    const data = pelanggans.map((p) => ({
      id: p.id,
      nama: p.nama,
      telepon: p.telepon,
      alamat: p.alamat,
      limitPiutang: p.limitPiutang,
      createdAt: p.createdAt,
      totalTransaksi: p._count.transaksi,
      totalBelanja: totalBelanjaMap[p.id as string] ?? 0,
      totalPiutang: totalPiutangMap[p.id as string] ?? 0,
      anggota: p.anggota,
    }));

    return reply.send({ ok: true, data });
  });

  app.post("/", async (request, reply) => {
    const { anggota, ...body } = createPelangganSchema.parse(request.body);
    const created = await prisma.$transaction(async (tx) => {
      validasiAnggotaUnik(anggota);
      const kode = `PLG-${pad(await nomorBerikutnya(tx, "PLG"))}`;
      const p = await tx.pelanggan.create({
        data: {
          ...body,
          kode,
          ...(anggota.length > 0
            ? { anggota: { create: anggota.map((a) => ({ nama: a.nama })) } }
            : {}),
        },
        include: { anggota: { orderBy: { createdAt: "asc" } } },
      });
      await catatAudit(tx, {
        userId: request.user.id,
        aksi: "BUAT_PELANGGAN",
        entitas: "Pelanggan",
        entitasId: p.id,
        detail: { kode, nama: p.nama, jumlahAnggota: p.anggota.length },
      });
      return p;
    });
    return reply.status(201).send({ ok: true, data: created });
  });

  // Detail satu pelanggan beserta daftar anggotanya.
  app.get("/:id", async (request: FastifyRequest, reply) => {
    const { id } = request.params as { id: string };
    const pelanggan = await prisma.pelanggan.findUnique({
      where: { id },
      include: { anggota: { orderBy: { createdAt: "asc" } } },
    });
    if (!pelanggan) {
      return reply.status(404).send({ ok: false, message: "Pelanggan tidak ditemukan" });
    }
    return reply.send({ ok: true, data: pelanggan });
  });

  // Frontend memakai PATCH. PUT tetap dilayani lewat handler yang sama.
  const updateHandler = async (request: FastifyRequest, reply: any) => {
    const { id } = request.params as { id: string };
    const { anggota, ...body } = updatePelangganSchema.parse(request.body);

    const existing = await prisma.pelanggan.findUnique({ where: { id } });
    if (!existing) {
      return reply.status(404).send({ ok: false, message: "Pelanggan tidak ditemukan" });
    }

    // body.telepon sudah dinormalisasi & divalidasi oleh schema (tidak perlu cek ulang)
    try {
      const updated = await prisma.$transaction(async (tx) => {
        // Nama pelanggan lama disertakan di audit agar perubahan mudah dilacak.
        if (anggota !== undefined) {
          await sinkronAnggota(tx, id, anggota);
        }
        const p = await tx.pelanggan.update({
          where: { id },
          data: body,
          include: { anggota: { orderBy: { createdAt: "asc" } } },
        });
        if (anggota !== undefined) {
          await catatAudit(tx, {
            userId: request.user.id,
            aksi: "UBAH_ANGGOTA_PELANGGAN",
            entitas: "Pelanggan",
            entitasId: id,
            detail: { nama: p.nama, jumlahAnggota: p.anggota.length },
          });
        }
        return p;
      });
      return reply.send({ ok: true, data: updated });
    } catch (err: any) {
      request.log.error(err);
      if (err instanceof AppError) {
        return reply.status(err.statusCode).send({ ok: false, message: err.message });
      }
      if (err?.code === "P2025") {
        return reply.status(404).send({ ok: false, message: "Pelanggan tidak ditemukan" });
      }
      if (err?.code === "P2002") {
        return reply.status(409).send({ ok: false, message: "Data pelanggan sudah dipakai (duplikat)." });
      }
      throw err;
    }
  };
  app.patch("/:id", updateHandler);
  app.put("/:id", updateHandler);

  app.delete("/:id", async (request: FastifyRequest, reply) => {
    const { id } = request.params as { id: string };

    const existing = await prisma.pelanggan.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      return reply.status(404).send({ ok: false, message: "Pelanggan tidak ditemukan" });
    }

    // Cek apakah pelanggan punya transaksi selesai
    const hasPaidTransaksi = await prisma.transaksi.count({
      where: { pelangganId: id, paymentStatus: "PAID" },
    });

    // Cek apakah pelanggan punya piutang aktif
    const hasAktifPiutang = await prisma.piutang.count({
      where: { pelangganId: id, status: "BELUM_LUNAS" },
    });

    if (hasPaidTransaksi > 0 || hasAktifPiutang > 0) {
      const detail: string[] = [];
      if (hasPaidTransaksi > 0) detail.push(`${hasPaidTransaksi} transaksi selesai`);
      if (hasAktifPiutang > 0) detail.push(`${hasAktifPiutang} piutang aktif`);
      return reply.status(409).send({
        ok: false,
        message: `Tidak dapat menghapus pelanggan karena memiliki ${detail.join(", ")}.`,
      });
    }

    try {
      await prisma.pelanggan.delete({ where: { id } });
      return reply.send({ ok: true, data: {} });
    } catch (err: any) {
      // Detail asli error muncul di terminal backend
      request.log.error(err);
      if (err?.code === "P2003") {
        // Masih ada data lain yang merujuk pelanggan ini (mis. transaksi VOID,
        // piutang lunas, pembayaran, dll) dan relasinya tidak cascade.
        return reply.status(409).send({
          ok: false,
          message: "Pelanggan tidak bisa dihapus karena masih punya data terkait (riwayat transaksi atau piutang).",
        });
      }
      if (err?.code === "P2025") {
        return reply.status(404).send({ ok: false, message: "Pelanggan tidak ditemukan" });
      }
      throw err;
    }
  });

  app.get("/teratas", async (request: FastifyRequest, reply) => {
    const { limit } = request.query as { limit?: string };
    const limitNum = Number(limit) || 10;

    // Dapatkan pelanggan dengan paling banyak transaksi selesai
    const pelaggans = await prisma.pelanggan.findMany({
      take: limitNum,
      orderBy: { nama: "asc" },
      include: {
        _count: {
          select: {
            transaksi: { where: { paymentStatus: "PAID" } },
          },
        },
      },
    });

    const pelangganIds = pelaggans.map((p) => p.id as string);

    const totalBelanjaMap: Record<string, number> = {};
    if (pelangganIds.length > 0) {
      const totalBelanjaResult = await prisma.transaksi.groupBy({
        by: ["pelangganId"],
        where: {
          pelangganId: { in: pelangganIds },
          paymentStatus: "PAID",
        },
        _sum: { subtotal: true },
      });
      for (const group of totalBelanjaResult) {
        const id = group.pelangganId as string;
        if (id) {
          totalBelanjaMap[id] = group._sum.subtotal ?? 0;
        }
      }
    }

    const totalPiutangMap: Record<string, number> = {};
    if (pelangganIds.length > 0) {
      const totalPiutangResult = await prisma.transaksi.groupBy({
        by: ["pelangganId"],
        where: {
          pelangganId: { in: pelangganIds },
          paymentStatus: { not: "PAID" },
        },
        _sum: { total: true },
      });
      for (const group of totalPiutangResult) {
        const id = group.pelangganId as string;
        if (id) {
          totalPiutangMap[id] = group._sum.total ?? 0;
        }
      }
    }

    const data = pelaggans.map((p) => ({
      id: p.id,
      nama: p.nama,
      telepon: p.telepon,
      alamat: p.alamat,
      limitPiutang: p.limitPiutang,
      totalTransaksi: (p as any)._count?.transaksi ?? 0,
      totalBelanja: totalBelanjaMap[p.id as string] ?? 0,
      totalPiutang: totalPiutangMap[p.id as string] ?? 0,
      createdAt: p.createdAt,
    }));

    return reply.send({ ok: true, data });
  });
}