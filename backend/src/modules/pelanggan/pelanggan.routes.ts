import { FastifyInstance, FastifyRequest } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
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

const cekTelepon = (v: string, ctx: z.RefinementCtx) => {
  if (v && !TELEPON_REGEX.test(v))
    ctx.addIssue({
      code: "custom",
      message: "Nomor HP tidak valid. Harus diawali 8 dan 9–12 digit.",
    });
};

// Nomor HP wajib diisi saat membuat pelanggan baru.
const teleponSchema = z
  .string({ required_error: "Nomor HP wajib diisi.", invalid_type_error: "Nomor HP wajib diisi." })
  .trim()
  .transform(normalizeTelepon)
  .superRefine((v, ctx) => {
    if (!v) {
      ctx.addIssue({ code: "custom", message: "Nomor HP wajib diisi." });
      return;
    }
    cekTelepon(v, ctx);
  });

// Update: field tidak dikirim berarti telepon tidak diubah.
const teleponUpdateSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    const raw = (v ?? "").trim();
    return raw ? normalizeTelepon(raw) : null;
  })
  .superRefine((v, ctx) => {
    if (v) cekTelepon(v, ctx);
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
  telepon: teleponUpdateSchema,
  alamat: alamatSchema,
  limitPiutang: limitSchema.optional(),
  catatan: catatanSchema,
  // Tidak dikirim = daftar anggota tidak diubah.
  anggota: anggotaListSchema.optional(),
});

// ---- Statistik kunjungan pelanggan (langsung vs piutang) ----
// Transaksi langsung = transaksi lunas non-KASBON. Kasbon dari POS punya
// transaksi KASBON + piutang, jadi dihitung sekali lewat piutang; kasbon
// manual hanya punya piutang. Keduanya digabung tanpa hitung ganda.

export type PeriodeStatistik = "30d" | "90d" | "all";

const HARI_MS = 24 * 60 * 60 * 1000;

export function parsePeriodeStatistik(raw?: string): PeriodeStatistik {
  return raw === "30d" || raw === "90d" ? raw : "all";
}

interface StatPelanggan {
  jumlahLangsung: number;
  totalLangsung: number;
  jumlahPiutang: number;
  totalPiutang: number;
  sisaPiutang: number;
  terakhirBelanja: string | null;
  frekuensi30: number;
  frekuensi90: number;
}

async function hitungStatistikPelanggan(
  pelangganIds: string[]
): Promise<Map<string, StatPelanggan>> {
  const hasil = new Map<string, StatPelanggan>();
  if (pelangganIds.length === 0) return hasil;

  const now = Date.now();
  const batas30 = new Date(now - 30 * HARI_MS);
  const batas90 = new Date(now - 90 * HARI_MS);

  const whereTransaksiLangsung = (
    extra?: Prisma.TransaksiWhereInput
  ): Prisma.TransaksiWhereInput => ({
    pelangganId: { in: pelangganIds },
    paymentStatus: "PAID",
    metodeBayar: { not: "KASBON" },
    ...extra,
  });

  const wherePiutang = (
    extra?: Prisma.PiutangWhereInput
  ): Prisma.PiutangWhereInput => ({
    pelangganId: { in: pelangganIds },
    ...extra,
  });

  const [
    transaksiAll,
    piutangAll,
    transaksi30,
    piutang30,
    transaksi90,
    piutang90,
  ] = await Promise.all([
    prisma.transaksi.groupBy({
      by: ["pelangganId"],
      where: whereTransaksiLangsung(),
      _count: { _all: true },
      _sum: { subtotal: true },
      _max: { paidAt: true, createdAt: true },
    }),
    prisma.piutang.groupBy({
      by: ["pelangganId"],
      where: wherePiutang(),
      _count: { _all: true },
      _sum: { total: true, sisa: true },
      _max: { createdAt: true },
    }),
    prisma.transaksi.groupBy({
      by: ["pelangganId"],
      where: whereTransaksiLangsung({ createdAt: { gte: batas30 } }),
      _count: { _all: true },
    }),
    prisma.piutang.groupBy({
      by: ["pelangganId"],
      where: wherePiutang({ createdAt: { gte: batas30 } }),
      _count: { _all: true },
    }),
    prisma.transaksi.groupBy({
      by: ["pelangganId"],
      where: whereTransaksiLangsung({ createdAt: { gte: batas90 } }),
      _count: { _all: true },
    }),
    prisma.piutang.groupBy({
      by: ["pelangganId"],
      where: wherePiutang({ createdAt: { gte: batas90 } }),
      _count: { _all: true },
    }),
  ]);

  const langsungMap = new Map<
    string,
    { jumlah: number; total: number; terakhir: Date | null }
  >();
  for (const g of transaksiAll) {
    if (!g.pelangganId) continue;
    const kandidat = [g._max?.paidAt, g._max?.createdAt].filter(
      (d): d is Date => Boolean(d)
    );
    langsungMap.set(g.pelangganId, {
      jumlah: g._count._all,
      total: g._sum.subtotal ?? 0,
      terakhir: kandidat.length ? new Date(Math.max(...kandidat.map((d) => d.getTime()))) : null,
    });
  }

  const piutangMap = new Map<
    string,
    { jumlah: number; total: number; sisa: number; terakhir: Date | null }
  >();
  for (const g of piutangAll) {
    if (!g.pelangganId) continue;
    piutangMap.set(g.pelangganId, {
      jumlah: g._count._all,
      total: g._sum.total ?? 0,
      sisa: g._sum.sisa ?? 0,
      terakhir: g._max?.createdAt ? new Date(g._max.createdAt) : null,
    });
  }

  const jumlahMap = (rows: { pelangganId: string | null; _count: { _all: number } }[]) => {
    const map = new Map<string, number>();
    for (const g of rows) {
      if (g.pelangganId) map.set(g.pelangganId, g._count._all);
    }
    return map;
  };
  const trx30Map = jumlahMap(transaksi30);
  const piutang30Map = jumlahMap(piutang30);
  const trx90Map = jumlahMap(transaksi90);
  const piutang90Map = jumlahMap(piutang90);

  for (const id of pelangganIds) {
    const l = langsungMap.get(id);
    const p = piutangMap.get(id);
    const terakhir =
      l?.terakhir && p?.terakhir
        ? l.terakhir > p.terakhir
          ? l.terakhir
          : p.terakhir
        : l?.terakhir ?? p?.terakhir ?? null;
    hasil.set(id, {
      jumlahLangsung: l?.jumlah ?? 0,
      totalLangsung: l?.total ?? 0,
      jumlahPiutang: p?.jumlah ?? 0,
      totalPiutang: p?.total ?? 0,
      sisaPiutang: p?.sisa ?? 0,
      terakhirBelanja: terakhir ? terakhir.toISOString() : null,
      frekuensi30: (trx30Map.get(id) ?? 0) + (piutang30Map.get(id) ?? 0),
      frekuensi90: (trx90Map.get(id) ?? 0) + (piutang90Map.get(id) ?? 0),
    });
  }

  return hasil;
}

export async function pelangganRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.pelangganRead)] }, async (request, reply) => {
    const { search, periode: periodeRaw } = request.query as {
      search?: string;
      periode?: string;
    };
    const periode = parsePeriodeStatistik(periodeRaw);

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
      },
    });

    const pelangganIds = pelanggans.map((p) => p.id);
    const statistik = await hitungStatistikPelanggan(pelangganIds);

    const data = pelanggans.map((p) => {
      const s = statistik.get(p.id) ?? {
        jumlahLangsung: 0,
        totalLangsung: 0,
        jumlahPiutang: 0,
        totalPiutang: 0,
        sisaPiutang: 0,
        terakhirBelanja: null,
        frekuensi30: 0,
        frekuensi90: 0,
      };
      const jumlahTotal = s.jumlahLangsung + s.jumlahPiutang;
      const totalBelanja = s.totalLangsung + s.totalPiutang;
      const frekuensiPeriode =
        periode === "30d"
          ? s.frekuensi30
          : periode === "90d"
            ? s.frekuensi90
            : jumlahTotal;

      return {
        id: p.id,
        nama: p.nama,
        telepon: p.telepon,
        alamat: p.alamat,
        limitPiutang: p.limitPiutang,
        createdAt: p.createdAt,
        // Backward-compatible: total kunjungan & total belanja gabungan.
        totalTransaksi: jumlahTotal,
        totalBelanja,
        // Nilai piutang kini total seluruh kasbon (langsung + piutang = totalBelanja).
        totalPiutang: s.totalPiutang,
        sisaPiutang: s.sisaPiutang,
        // Rincian langsung vs piutang.
        jumlahLangsung: s.jumlahLangsung,
        totalLangsung: s.totalLangsung,
        jumlahPiutang: s.jumlahPiutang,
        jumlahTotal,
        terakhirBelanja: s.terakhirBelanja,
        frekuensi30: s.frekuensi30,
        frekuensi90: s.frekuensi90,
        frekuensiPeriode,
        periode,
        anggota: p.anggota,
      };
    });

    return reply.send({ ok: true, data, meta: { periode } });
  });

  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.pelangganCreate)] }, async (request, reply) => {
    const { anggota, ...body } = createPelangganSchema.parse(request.body);
    const created = await prisma.$transaction(async (tx) => {
      validasiAnggotaUnik(anggota);
      if (body.telepon) {
        const existing = await tx.pelanggan.findFirst({
          where: { telepon: { in: teleponVariants(body.telepon) } },
          select: { id: true, nama: true, telepon: true },
        });
        if (existing) {
          throw new AppError(
            `Nomor HP sudah terdaftar atas nama ${existing.nama}.`,
            409,
            "PELANGGAN_DUPLIKAT",
            { existing }
          );
        }
      }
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
  app.get("/:id", { preHandler: [requirePermissions(PERMISSIONS.pelangganRead)] }, async (request: FastifyRequest, reply) => {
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
  app.patch("/:id", { preHandler: [requirePermissions(PERMISSIONS.pelangganUpdate)] }, updateHandler);
  app.put("/:id", { preHandler: [requirePermissions(PERMISSIONS.pelangganUpdate)] }, updateHandler);

  app.delete("/:id", { preHandler: [requirePermissions(PERMISSIONS.pelangganDelete)] }, async (request: FastifyRequest, reply) => {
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

  app.get("/teratas", { preHandler: [requirePermissions(PERMISSIONS.pelangganRead)] }, async (request: FastifyRequest, reply) => {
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