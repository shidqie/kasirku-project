import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError, NotFoundError } from "../../shared/errors.js";
import { pastikanBarcodeUnik } from "../produk/satuan.js";

const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 jam

const pushSchema = z.object({
  barcode: z.string().trim().min(1, "Barcode wajib diisi").max(128),
});

const assignBarcodeSchema = z.object({
  produkId: z.string().trim().min(1, "Produk wajib dipilih"),
  barcode: z.string().trim().min(1, "Barcode wajib diisi").max(128),
});

const createProdukScanSchema = z.object({
  nama: z.string().trim().min(1, "Nama produk wajib diisi").max(160),
  kategori: z.string().trim().max(80).optional(),
  satuan: z.string().trim().max(40).optional(),
  hargaJual: z.coerce.number().int().positive("Harga jual harus lebih dari 0"),
  hargaBeli: z.coerce.number().int().min(0).optional(),
  stok: z.coerce.number().int().min(0).optional(),
  barcode: z.string().trim().max(128).optional().nullable(),
});

async function requireActiveSession(code: string) {
  const session = await prisma.scanSession.findUnique({
    where: { code },
    select: { id: true, aktif: true, expiresAt: true },
  });
  if (!session || !session.aktif || session.expiresAt.getTime() <= Date.now()) {
    throw new AppError(
      "Sesi scanner tidak aktif atau sudah kedaluwarsa. Scan ulang QR di monitor kasir.",
      410,
      "SCAN_SESSION_EXPIRED"
    );
  }
  return session;
}

async function generateUniqueSku() {
  for (let i = 0; i < 10; i += 1) {
    const kandidat = `PRD-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    const ada = await prisma.produk.findUnique({
      where: { sku: kandidat },
      select: { id: true },
    });
    if (!ada) return kandidat;
  }
  return `PRD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function buildBarcodeCandidates(barcode: string): string[] {
  const candidates = new Set<string>([barcode]);
  if (/^0+\d+$/.test(barcode)) {
    candidates.add(barcode.replace(/^0+/, ""));
  } else if (/^\d{12}$/.test(barcode)) {
    candidates.add(`0${barcode}`);
  }
  return [...candidates];
}

function formatNamaProduk(
  nama: string,
  atribut?: string | null,
  indukNama?: string | null
): string {
  const base = indukNama ? `${indukNama} — ${atribut || nama}` : atribut ? `${nama} — ${atribut}` : nama;
  return base.trim();
}

export async function scanSessionRoutes(app: FastifyInstance) {
  // Buat sesi pairing baru dari Monitor Utama (butuh login).
  app.post("/", { preHandler: [authenticate] }, async (request, reply) => {
    const code = crypto.randomBytes(12).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const session = await prisma.scanSession.create({
      data: {
        code,
        userId: request.user.id,
        aktif: true,
        expiresAt,
      },
      select: { id: true, code: true, expiresAt: true },
    });

    return reply.status(201).send({ ok: true, data: session });
  });

  // HP Scanner mengirim hasil scan tanpa perlu login ulang (cukup kode sesi aktif).
  app.post<{ Params: { code: string } }>(
    "/:code/push",
    {
      config: {
        rateLimit: { max: 120, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const { code } = request.params;
      const { barcode } = pushSchema.parse(request.body);

      const session = await prisma.scanSession.findUnique({
        where: { code },
        select: { id: true, aktif: true, expiresAt: true },
      });

      if (!session || !session.aktif || session.expiresAt.getTime() <= Date.now()) {
        throw new AppError(
          "Sesi scanner tidak aktif atau sudah kedaluwarsa. Scan ulang QR di monitor kasir.",
          410,
          "SCAN_SESSION_EXPIRED"
        );
      }

      const event = await prisma.scanEvent.create({
        data: {
          sessionId: session.id,
          barcode,
        },
        select: { id: true, barcode: true, createdAt: true },
      });

      const codeList = buildBarcodeCandidates(barcode);
      let produk: { nama: string; satuan: string; hargaJual: number } | null = null;

      const foundProduk = await prisma.produk.findFirst({
        where: { barcode: { in: codeList }, dihapus: false },
        select: {
          nama: true,
          atribut: true,
          satuan: true,
          hargaJual: true,
          induk: { select: { nama: true } },
        },
      });

      if (foundProduk) {
        produk = {
          nama: formatNamaProduk(foundProduk.nama, foundProduk.atribut, foundProduk.induk?.nama),
          satuan: foundProduk.satuan,
          hargaJual: foundProduk.hargaJual,
        };
      } else {
        const foundSatuan = await prisma.produkSatuan.findFirst({
          where: {
            barcode: { in: codeList },
            aktif: true,
            produk: { dihapus: false },
          },
          select: {
            nama: true,
            hargaJual: true,
            produk: {
              select: {
                nama: true,
                atribut: true,
                induk: { select: { nama: true } },
              },
            },
          },
        });
        if (foundSatuan) {
          produk = {
            nama: formatNamaProduk(
              foundSatuan.produk.nama,
              foundSatuan.produk.atribut,
              foundSatuan.produk.induk?.nama
            ),
            satuan: foundSatuan.nama,
            hargaJual: foundSatuan.hargaJual,
          };
        }
      }

      return reply.status(201).send({ ok: true, data: { ...event, produk } });
    }
  );

  // Cari produk aktif dari HP Scanner untuk opsi "Tambahkan ke daftar produk yang sudah ada".
  app.get<{ Params: { code: string }; Querystring: { q?: string } }>(
    "/:code/produk",
    {
      config: {
        rateLimit: { max: 120, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      await requireActiveSession(request.params.code);
      const q = (request.query.q ?? "").trim();

      const items = await prisma.produk.findMany({
        where: {
          dihapus: false,
          varian: { none: {} },
          ...(q
            ? {
                OR: [
                  { nama: { contains: q, mode: "insensitive" } },
                  { merek: { contains: q, mode: "insensitive" } },
                  { kategori: { contains: q, mode: "insensitive" } },
                  { barcode: { contains: q, mode: "insensitive" } },
                  { induk: { nama: { contains: q, mode: "insensitive" } } },
                ],
              }
            : {}),
        },
        orderBy: { nama: "asc" },
        take: 25,
        select: {
          id: true,
          nama: true,
          atribut: true,
          satuan: true,
          hargaJual: true,
          barcode: true,
          kategori: true,
          induk: { select: { nama: true } },
        },
      });

      const data = items.map((p) => ({
        id: p.id,
        nama: formatNamaProduk(p.nama, p.atribut, p.induk?.nama),
        satuan: p.satuan,
        hargaJual: p.hargaJual,
        barcode: p.barcode,
        kategori: p.kategori,
      }));

      return reply.send({ ok: true, data });
    }
  );

  // Ganti barcode produk yang sudah ada dari HP Scanner.
  app.post<{ Params: { code: string } }>(
    "/:code/assign-barcode",
    {
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const session = await requireActiveSession(request.params.code);
      const { produkId, barcode } = assignBarcodeSchema.parse(request.body);

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.produk.findFirst({
          where: { id: produkId, dihapus: false },
          select: {
            id: true,
            nama: true,
            atribut: true,
            satuan: true,
            hargaJual: true,
            induk: { select: { nama: true } },
          },
        });
        if (!existing) throw new NotFoundError("Produk tidak ditemukan.");

        await pastikanBarcodeUnik(tx, [barcode], { produkId });

        await tx.produk.update({
          where: { id: produkId },
          data: { barcode },
        });
        await tx.produkSatuan.updateMany({
          where: { produkId, isDasar: true },
          data: { barcode },
        });
        await tx.scanEvent.create({
          data: { sessionId: session.id, barcode },
        });

        return {
          id: existing.id,
          nama: formatNamaProduk(existing.nama, existing.atribut, existing.induk?.nama),
          satuan: existing.satuan,
          hargaJual: existing.hargaJual,
          barcode,
        };
      });

      return reply.send({ ok: true, data: updated });
    }
  );

  // Tambahkan produk baru langsung dari HP Scanner (barcode opsional).
  app.post<{ Params: { code: string } }>(
    "/:code/create-produk",
    {
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const session = await requireActiveSession(request.params.code);
      const body = createProdukScanSchema.parse(request.body);
      const cleanBarcode = body.barcode?.trim() || null;
      const satuan = body.satuan?.trim() || "Pcs";
      const kategori = body.kategori?.trim() || "Umum";

      const created = await prisma.$transaction(async (tx) => {
        if (cleanBarcode) {
          await pastikanBarcodeUnik(tx, [cleanBarcode]);
        }
        const sku = await generateUniqueSku();
        const produk = await tx.produk.create({
          data: {
            sku,
            barcode: cleanBarcode,
            nama: body.nama,
            kategori,
            satuan,
            hargaBeli: body.hargaBeli ?? 0,
            hargaJual: body.hargaJual,
            stok: body.stok ?? 0,
            aktif: true,
            satuanJual: {
              create: {
                nama: satuan,
                faktorKonversi: 1,
                hargaJual: body.hargaJual,
                barcode: cleanBarcode,
                isDasar: true,
                aktif: true,
                urutan: 0,
              },
            },
          },
          select: {
            id: true,
            nama: true,
            satuan: true,
            hargaJual: true,
            barcode: true,
          },
        });

        if (cleanBarcode) {
          await tx.scanEvent.create({
            data: { sessionId: session.id, barcode: cleanBarcode },
          });
        }

        return produk;
      });

      return reply.status(201).send({ ok: true, data: created });
    }
  );

  // Monitor Utama mengambil barcode baru dan menandainya consumed agar tidak dobel.
  app.get<{ Params: { code: string } }>(
    "/:code/events",
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { code } = request.params;

      const session = await prisma.scanSession.findUnique({
        where: { code },
        select: { id: true, userId: true, aktif: true, expiresAt: true },
      });
      if (!session) throw new NotFoundError("Sesi scanner tidak ditemukan.");
      if (session.userId !== request.user.id) {
        throw new ForbiddenError("Sesi scanner ini bukan milik akun Anda.");
      }
      if (!session.aktif || session.expiresAt.getTime() <= Date.now()) {
        return reply.send({ ok: true, data: { active: false, events: [] } });
      }

      const events = await prisma.$transaction(async (tx) => {
        const pending = await tx.scanEvent.findMany({
          where: { sessionId: session.id, consumed: false },
          orderBy: { createdAt: "asc" },
          take: 25,
          select: { id: true, barcode: true, createdAt: true },
        });
        if (pending.length > 0) {
          await tx.scanEvent.updateMany({
            where: { id: { in: pending.map((e) => e.id) } },
            data: { consumed: true },
          });
        }
        return pending;
      });

      return reply.send({ ok: true, data: { active: true, events } });
    }
  );

  // Putuskan sesi pairing.
  app.delete<{ Params: { code: string } }>(
    "/:code",
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { code } = request.params;
      const session = await prisma.scanSession.findUnique({
        where: { code },
        select: { id: true, userId: true },
      });
      if (!session) return reply.send({ ok: true });
      if (session.userId !== request.user.id) {
        throw new ForbiddenError("Sesi scanner ini bukan milik akun Anda.");
      }
      await prisma.scanSession.update({
        where: { id: session.id },
        data: { aktif: false },
      });
      return reply.send({ ok: true });
    }
  );
}
