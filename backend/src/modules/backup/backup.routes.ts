import { FastifyInstance } from "fastify";
import { z } from "zod";
import { Role } from "@prisma/client";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { AppError } from "../../shared/errors.js";
import {
  BACKUP_SCOPES,
  MAX_BACKUP_FILE_BYTES,
  executeRestoreFromPayload,
  generateBackupJson,
  getBackupMeta,
  validateBackupPayload,
  type BackupScope,
} from "./backup.service.js";

const exportSchema = z.object({
  scopes: z.array(z.enum(BACKUP_SCOPES)).min(1).default(["all"]),
});

const restoreSchema = z.object({
  payload: z.unknown(),
  mode: z.enum(["simulate", "merge", "empty"]).default("simulate"),
  confirm: z.boolean().default(false),
});

export async function backupRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // Info metadata, jumlah record tiap tabel, backup terakhir, & riwayat dari AuditLog
  app.get(
    "/meta",
    { preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)] },
    async (_request, reply) => {
      const meta = await getBackupMeta();
      return reply.send({ ok: true, data: meta });
    }
  );

  // Kompatibilitas endpoint riwayat yang dipakai frontend lama
  app.get(
    "/riwayat",
    { preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)] },
    async (_request, reply) => {
      const meta = await getBackupMeta();
      return reply.send({ ok: true, data: meta.riwayat });
    }
  );

  // Buat & unduh backup JSON terstruktur nyata (tanpa rahasia/password)
  app.post(
    "/export",
    {
      preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)],
      bodyLimit: 1024 * 1024,
    },
    async (request, reply) => {
      const parsed = exportSchema.safeParse(request.body ?? { scopes: ["all"] });
      if (!parsed.success) {
        throw new AppError("Pilihan cakupan backup tidak valid.", 400);
      }
      const userId = request.user.id;
      const result = await generateBackupJson(
        userId,
        parsed.data.scopes as BackupScope[]
      );
      return reply.send({ ok: true, data: result });
    }
  );

  // Validasi file backup JSON (checksum, versi, field rahasia, konflik ID) tanpa menulis DB
  app.post(
    "/restore/validate",
    {
      preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)],
      bodyLimit: MAX_BACKUP_FILE_BYTES,
    },
    async (request, reply) => {
      const body = request.body as { payload?: unknown } | unknown;
      const raw =
        body && typeof body === "object" && "payload" in body
          ? (body as { payload: unknown }).payload
          : body;
      const result = await validateBackupPayload(raw);
      return reply.send({ ok: true, data: result });
    }
  );

  // Eksekusi restore data — khusus OWNER atau ADMIN dengan izin pengaturanUpdate
  app.post(
    "/restore",
    {
      preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)],
      bodyLimit: MAX_BACKUP_FILE_BYTES,
    },
    async (request, reply) => {
      if (request.user.role !== Role.OWNER && request.user.role !== Role.ADMIN) {
        throw new AppError(
          "Hanya Owner atau Admin berizin yang dapat menjalankan restore data.",
          403
        );
      }
      const parsed = restoreSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError("Permintaan restore tidak valid.", 400);
      }
      const result = await executeRestoreFromPayload(
        parsed.data.payload,
        request.user.id,
        parsed.data.mode,
        parsed.data.confirm
      );
      return reply.send({ ok: true, data: result });
    }
  );
}
