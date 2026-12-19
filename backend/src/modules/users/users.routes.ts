import { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import {
  OWNER_MANAGER_ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  permissionsForRole,
} from "../../shared/permissions.js";
import { AppError, ForbiddenError, NotFoundError } from "../../shared/errors.js";
import { catatAudit } from "../../shared/audit.js";

const roleSchema = z.enum(["OWNER", "ADMIN", "KASIR"]);

const createUserSchema = z.object({
  nama: z.string().trim().min(1).max(100),
  email: z.string().trim().email(),
  password: z.string().min(6).max(100),
  role: roleSchema.default("KASIR"),
  aktif: z.boolean().default(true),
});

const updateUserSchema = z.object({
  nama: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().optional(),
  password: z.string().min(6).max(100).optional(),
  role: roleSchema.optional(),
  aktif: z.boolean().optional(),
});

const userSelect = {
  id: true,
  nama: true,
  email: true,
  role: true,
  aktif: true,
  status: true,
  permissions: true,
  createdAt: true,
  updatedAt: true,
} as const;

function bolehKelolaRole(requesterRole: string, targetRole: Role) {
  return targetRole !== Role.OWNER || OWNER_MANAGER_ROLES.includes(requesterRole as Role);
}

function pastikanBolehKelola(requesterRole: string, targetRole: Role) {
  if (!bolehKelolaRole(requesterRole, targetRole)) {
    throw new ForbiddenError(
      "Hanya Owner yang dapat menambah, mengubah, atau menghapus akun Owner."
    );
  }
}

async function pastikanOwnerAktifTersisa(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string
) {
  const jumlah = await tx.user.count({
    where: { role: Role.OWNER, aktif: true, id: { not: userId } },
  });
  if (jumlah === 0) {
    throw new AppError(
      "Owner aktif terakhir tidak dapat dinonaktifkan, diturunkan, atau dihapus.",
      409,
      "OWNER_TERAKHIR"
    );
  }
}

export async function usersRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get(
    "/",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaRead)] },
    async (_req, reply) => {
      const users = await prisma.user.findMany({
        select: userSelect,
        orderBy: [{ role: "asc" }, { nama: "asc" }],
      });
      return reply.send({ ok: true, data: users });
    }
  );

  // Matriks izin peran untuk ditampilkan di halaman Pengguna & Peran.
  app.get(
    "/peran",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaRead)] },
    async (_req, reply) => {
      return reply.send({ ok: true, data: ROLE_PERMISSIONS });
    }
  );

  app.post(
    "/",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaCreate)] },
    async (request, reply) => {
      const body = createUserSchema.parse(request.body);
      pastikanBolehKelola(request.user.role, body.role);

      const existing = await prisma.user.findUnique({
        where: { email: body.email },
        select: { id: true },
      });
      if (existing) {
        throw new AppError("Email sudah terdaftar.", 409, "EMAIL_DUPLIKAT");
      }

      const passwordHash = await bcrypt.hash(body.password, 10);
      const created = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            nama: body.nama,
            email: body.email,
            passwordHash,
            role: body.role,
            aktif: body.aktif,
            status: "ACTIVE",
            permissions: permissionsForRole(body.role),
          },
          select: userSelect,
        });
        await catatAudit(tx, {
          userId: request.user.id,
          aksi: "PENGGUNA_DITAMBAH",
          entitas: "User",
          entitasId: user.id,
          detail: { nama: user.nama, email: user.email, role: user.role, aktif: user.aktif },
        });
        return user;
      });

      return reply.status(201).send({ ok: true, data: created });
    }
  );

  app.patch(
    "/:id",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaUpdate)] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = updateUserSchema.parse(request.body);
      const existing = await prisma.user.findUnique({
        where: { id },
        select: userSelect,
      });
      if (!existing) throw new NotFoundError("Pengguna tidak ditemukan");

      pastikanBolehKelola(request.user.role, existing.role);
      if (body.role !== undefined) {
        if (body.role !== existing.role) {
          // Mengubah peran adalah aksi sensitif: butuh izin peran.manage.
          if (!request.user.permissions.includes("*") && !request.user.permissions.includes(PERMISSIONS.peranManage)) {
            throw new ForbiddenError("Izin tidak mencukupi untuk mengubah peran pengguna.");
          }
        }
        pastikanBolehKelola(request.user.role, body.role);
      }
      if (existing.id === request.user.id && body.aktif === false) {
        throw new AppError("Tidak dapat menonaktifkan akun sendiri.", 400, "AKUN_SENDIRI");
      }

      const emailChanged = body.email !== undefined && body.email !== existing.email;
      if (emailChanged) {
        const duplikat = await prisma.user.findUnique({
          where: { email: body.email },
          select: { id: true },
        });
        if (duplikat && duplikat.id !== id) {
          throw new AppError("Email sudah terdaftar.", 409, "EMAIL_DUPLIKAT");
        }
      }

      const roleBerubah = body.role !== undefined && body.role !== existing.role;
      const aktifBerubah = body.aktif !== undefined && body.aktif !== existing.aktif;
      const passwordBerubah = body.password !== undefined;

      const updated = await prisma.$transaction(async (tx) => {
        if (existing.role === Role.OWNER && (aktifBerubah && body.aktif === false || roleBerubah)) {
          await pastikanOwnerAktifTersisa(tx, existing.id);
        }
        const passwordHash = passwordBerubah
          ? await bcrypt.hash(body.password as string, 10)
          : undefined;
        const user = await tx.user.update({
          where: { id },
          data: {
            ...(body.nama !== undefined ? { nama: body.nama } : {}),
            ...(body.email !== undefined ? { email: body.email } : {}),
            ...(body.aktif !== undefined ? { aktif: body.aktif } : {}),
            ...(body.role !== undefined
              ? { role: body.role, permissions: permissionsForRole(body.role) }
              : {}),
            ...(passwordHash !== undefined ? { passwordHash } : {}),
            ...(roleBerubah || aktifBerubah || passwordBerubah
              ? { tokenVersion: { increment: 1 } }
              : {}),
          },
          select: userSelect,
        });
        await catatAudit(tx, {
          userId: request.user.id,
          aksi: "PENGGUNA_DIUBAH",
          entitas: "User",
          entitasId: user.id,
          detail: {
            nama: user.nama,
            email: user.email,
            ...(roleBerubah ? { roleLama: existing.role, roleBaru: user.role } : {}),
            ...(aktifBerubah ? { aktifLama: existing.aktif, aktifBaru: user.aktif } : {}),
            ...(passwordBerubah ? { passwordDiubah: true } : {}),
          },
        });
        return user;
      });

      return reply.send({ ok: true, data: updated });
    }
  );

  app.delete(
    "/:id",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaDelete)] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (id === request.user.id) {
        throw new AppError("Tidak dapat menghapus akun sendiri.", 400, "AKUN_SENDIRI");
      }
      const existing = await prisma.user.findUnique({
        where: { id },
        select: userSelect,
      });
      if (!existing) throw new NotFoundError("Pengguna tidak ditemukan");
      pastikanBolehKelola(request.user.role, existing.role);

      try {
        await prisma.$transaction(async (tx) => {
          if (existing.role === Role.OWNER && existing.aktif) {
            await pastikanOwnerAktifTersisa(tx, existing.id);
          }
          await tx.user.delete({ where: { id } });
          await catatAudit(tx, {
            userId: request.user.id,
            aksi: "PENGGUNA_DIHAPUS",
            entitas: "User",
            entitasId: existing.id,
            detail: { nama: existing.nama, email: existing.email, role: existing.role },
          });
        });
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === "P2003") {
          throw new AppError(
            "Pengguna tidak dapat dihapus karena masih memiliki data terkait. Nonaktifkan akun sebagai gantinya.",
            409,
            "PENGGUNA_TERPAUT"
          );
        }
        throw err;
      }

      return reply.send({ ok: true, data: { id } });
    }
  );
}
