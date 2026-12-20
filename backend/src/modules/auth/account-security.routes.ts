import type { FastifyInstance, FastifyRequest } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { prisma } from "../../shared/db.js";
import { AppError, ConflictError, ForbiddenError, UnauthorizedError } from "../../shared/errors.js";

const passwordBaru = z.string().min(8, "Password minimal 8 karakter")
  .max(72, "Password terlalu panjang")
  .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "Password maksimal 72 byte")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password harus mengandung huruf dan angka");

const changePassword = z.object({
  passwordLama: z.string().min(1, "Password saat ini wajib diisi"),
  passwordBaru,
  passwordKonfirmasi: z.string(),
}).refine((v) => v.passwordBaru === v.passwordKonfirmasi, {
  message: "Konfirmasi password tidak cocok",
  path: ["passwordKonfirmasi"],
});

const setPin = z.object({
  password: z.string().min(1, "Password akun wajib diisi"),
  pinBaru: z.string().regex(/^\d{4,8}$/, "PIN harus 4–8 digit"),
  pinKonfirmasi: z.string(),
}).refine((v) => v.pinBaru === v.pinKonfirmasi, {
  message: "Konfirmasi PIN tidak cocok",
  path: ["pinKonfirmasi"],
});

function requireFullSession(request: FastifyRequest) {
  if (request.user.scope) throw new ForbiddenError("Gunakan sesi akun utama.");
}

function requireOwner(request: FastifyRequest) {
  requireFullSession(request);
  if (request.user.role !== "OWNER") throw new ForbiddenError("PIN ini hanya untuk pemilik toko.");
}

async function accountWithPassword(id: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, passwordHash: true, pinOwnerHash: true, tokenVersion: true, aktif: true, status: true },
  });
  if (!user || !user.aktif || user.status !== "ACTIVE" || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError("Password akun tidak sesuai.", 400, "PASSWORD_INVALID");
  }
  return user;
}

export async function accountSecurityRoutes(app: FastifyInstance) {
  const protectedAction = { preHandler: [authenticate], config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } };

  app.get("/pin-status", { preHandler: [authenticate] }, async (request) => {
    requireFullSession(request);
    if (request.user.role !== "OWNER") return { ok: true, data: { canManage: false, configured: false } };
    const user = await prisma.user.findUnique({
      where: { id: request.user.id }, select: { pinOwnerHash: true },
    });
    return { ok: true, data: { canManage: true, configured: Boolean(user?.pinOwnerHash) } };
  });

  app.post("/set-pin", protectedAction, async (request) => {
    requireOwner(request);
    const input = setPin.parse(request.body);
    const user = await accountWithPassword(request.user.id, input.password);
    const hash = await bcrypt.hash(input.pinBaru, 10);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id: user.id, passwordHash: user.passwordHash, pinOwnerHash: user.pinOwnerHash,
          tokenVersion: user.tokenVersion, aktif: true, status: "ACTIVE", role: "OWNER" },
        data: { pinOwnerHash: hash },
      });
      if (updated.count !== 1) throw new ConflictError("Akun berubah. Muat ulang lalu coba lagi.");
      await tx.auditLog.create({ data: {
        userId: user.id, aksi: "AUTH_PIN_CHANGED", entitas: "User", entitasId: user.id,
      } });
    });
    return { ok: true, message: "PIN berhasil diatur." };
  });

  app.post("/change-password", protectedAction, async (request) => {
    requireFullSession(request);
    const input = changePassword.parse(request.body);
    const user = await accountWithPassword(request.user.id, input.passwordLama);
    if (await bcrypt.compare(input.passwordBaru, user.passwordHash)) {
      throw new AppError("Gunakan password yang berbeda.", 400, "PASSWORD_UNCHANGED");
    }
    const hash = await bcrypt.hash(input.passwordBaru, 10);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id: user.id, passwordHash: user.passwordHash, tokenVersion: user.tokenVersion,
          aktif: true, status: "ACTIVE" },
        data: { passwordHash: hash, tokenVersion: { increment: 1 } },
      });
      if (updated.count !== 1) throw new ConflictError("Akun berubah. Masuk kembali.");
      await tx.auditLog.create({ data: {
        userId: user.id, aksi: "AUTH_PASSWORD_CHANGED", entitas: "User", entitasId: user.id,
      } });
    });
    return { ok: true, message: "Password diubah. Silakan masuk kembali." };
  });
}
