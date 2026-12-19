import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { buatBackupManual, daftarkanBackupOtomatis, batalkanBackupOtomatis, dapatkanRiwayatBackup, unduhBackup, buatBackupPengamanSebelumRestore, jalankanRestore, hapusBackup } from "./backup.service.js";

export async function backupRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // ===== BACKUP MANUAL =====
  app.post("/manual", { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] }, async (request, reply) => {
    try {
      const userId = (request as any).user?.id || "system";
      const result = await buatBackupManual(userId);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      const status = err.status || 500;
      return reply.status(status).send({ ok: false, error: err.message });
    }
  });

  // ===== BACKUP OTOMATIS =====
  app.post<{
    Body: { frekuensi: "harian" | "mingguan" | "bulanan"; waktu: string; retensiHari: number };
  }>("/otomatis/daftarkan", { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] }, async (request, reply) => {
    try {
      const storeId = (request as any).user?.storeId || "default-store";
      const { frekuensi, waktu, retensiHari } = request.body;
      if (!frekuensi || !waktu) {
        return reply.status(400).send({ ok: false, error: "Frekuensi dan waktu wajib diisi" });
      }
      const result = await daftarkanBackupOtomatis(storeId, frekuensi, waktu, retensiHari);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });

  app.post("/otomatis/batalkan", { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] }, async (request, reply) => {
    try {
      const storeId = (request as any).user?.storeId || "default-store";
      const result = await batalkanBackupOtomatis(storeId);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });

  // ===== RIWAYAT BACKUP =====
  app.get<{ Querystring: { jenis?: string; status?: string; tanggal?: string } }>(
    "/riwayat",
    { preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)] },
    async (request, reply) => {
    try {
      const storeId = (request as any).user?.storeId || "default-store";
      const filter = request.query;
      const result = await dapatkanRiwayatBackup(storeId, filter);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });

  // ===== UNDHAP BACKUP =====
  app.get<{ Params: { backupId: string } }>("/:backupId/unduh", { preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)] }, async (request, reply) => {
    try {
      const backupId = request.params.backupId;
      const result = await unduhBackup(backupId);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });

  // ===== RESTORE DATA =====
  app.post<{
    Body: { backupId: string; opsi?: { denganPengaman?: boolean; validasiHanya?: boolean } };
  }>("/restore", { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] }, async (request, reply) => {
    try {
      const backupId = request.body.backupId;
      const userId = (request as any).user?.id || "system";
      const opsi = request.body.opsi || { denganPengaman: true, validasiHanya: false };
      const result = await jalankanRestore(backupId, userId, opsi);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });

  // ===== BACKUP PENGAMAN SEBELUM RESTORE =====
  app.post<{ Params: { backupId: string } }>(
    "/restore/pengaman/:backupId",
    { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] },
    async (request, reply) => {
    try {
      const backupId = request.params.backupId;
      const userId = (request as any).user?.id || "system";
      const result = await buatBackupPengamanSebelumRestore("default-store", userId);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });

  // ===== HAPUS BACKUP =====
  app.delete<{ Params: { backupId: string } }>("/:backupId", { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] }, async (request, reply) => {
    try {
      const backupId = request.params.backupId;
      const userId = (request as any).user?.id || "system";
      const result = await hapusBackup(backupId, userId);
      return reply.send({ ok: true, data: result });
    } catch (err: any) {
      return reply.status(500).send({ ok: false, error: err.message });
    }
  });
}
