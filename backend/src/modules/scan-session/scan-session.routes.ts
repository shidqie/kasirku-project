import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError, NotFoundError } from "../../shared/errors.js";

const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 jam

const pushSchema = z.object({
  barcode: z.string().trim().min(1, "Barcode wajib diisi").max(128),
});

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

      return reply.status(201).send({ ok: true, data: event });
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
