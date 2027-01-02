import { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../../shared/db.js";
import { enforceEmailRateLimit } from "../../middleware/rate-limit.js";
import {
  forgotPasswordSchema,
  googleLoginSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyPinSchema,
} from "./auth.schema.js";
import {
  loginWithGoogle,
  registerUser,
  requestPasswordReset,
  resendVerificationCode,
  resetPasswordWithToken,
  validateUserCredentials,
  verifyEmailCode,
} from "./auth.service.js";
import { verifyOwnerPin } from "./pin-owner.service.js";
import { permissionsForRole } from "../../shared/permissions.js";

export async function loginController(request: FastifyRequest, reply: FastifyReply) {
  const parsed = loginSchema.parse(request.body);
  const user = await validateUserCredentials(parsed);
  const expiresIn = parsed.rememberMe ? "30d" : "7d";
  const token = await reply.jwtSign(user, { expiresIn });

  await prisma.auditLog
    .create({
      data: {
        userId: user.id,
        aksi: "AUTH_LOGIN",
        entitas: "User",
        entitasId: user.id,
        detail: { ipAddress: request.ip, method: "PASSWORD", status: "BERHASIL" },
      },
    })
    .catch(() => {});

  return reply.send({
    ok: true,
    data: {
      token,
      user,
    },
  });
}

export async function registerController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const parsed = registerSchema.parse(request.body);
  const { emailSent, ...user } = await registerUser(parsed);

  // Akun baru masih PENDING: belum boleh mendapat token/sesi.
  return reply.status(201).send({
    ok: true,
    message: emailSent
      ? "Pendaftaran berhasil. Cek email untuk kode verifikasi."
      : "Pendaftaran berhasil, tetapi email verifikasi gagal dikirim. Minta kirim ulang kode.",
    data: { user, emailSent },
  });
}

export async function verifyEmailController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { email, code } = verifyEmailSchema.parse(request.body);
  enforceEmailRateLimit(email, 10, 15 * 60 * 1000);
  const result = await verifyEmailCode(email, code);

  return reply.send({
    ok: true,
    message: result.alreadyVerified
      ? "Email sudah terverifikasi."
      : "Email berhasil diverifikasi. Akun menunggu persetujuan admin.",
    data: result,
  });
}

export async function resendVerificationController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { email } = resendVerificationSchema.parse(request.body);
  enforceEmailRateLimit(email, 5, 15 * 60 * 1000);
  await resendVerificationCode(email);

  return reply.send({
    ok: true,
    message: "Jika email terdaftar dan belum terverifikasi, kode baru telah dikirim.",
  });
}

export async function googleLoginController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { idToken, rememberMe } = googleLoginSchema.parse(request.body);
  // loginWithGoogle mengembalikan { user, isNew }; isNew true jika akun baru dibuat
  const { user, isNew } = await loginWithGoogle(idToken);
  const expiresIn = rememberMe ? "30d" : "7d";
  const token = await reply.jwtSign(user, { expiresIn });

  await prisma.auditLog.create({
    data: {
      userId: user.id, aksi: "AUTH_LOGIN", entitas: "User", entitasId: user.id,
      detail: { ipAddress: request.ip, method: "GOOGLE", status: "BERHASIL" },
    },
  }).catch(() => {});


  return reply.status(isNew ? 201 : 200).send({
    ok: true,
    data: {
      token,
      user,
      isNew,
    },
  });
}

export async function forgotPasswordController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { email } = forgotPasswordSchema.parse(request.body);
  enforceEmailRateLimit(email);
  await requestPasswordReset(email);

  return reply.send({
    ok: true,
    message: "Jika email terdaftar, tautan atur ulang kata sandi telah dikirim.",
  });
}

export async function resetPasswordController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { token, password } = resetPasswordSchema.parse(request.body);
  await resetPasswordWithToken(token, password);

  return reply.send({
    ok: true,
    message: "Kata sandi berhasil diperbarui. Silakan masuk kembali.",
  });
}

export async function loginHistoryController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const logs = await prisma.auditLog.findMany({
    where: { userId: request.user.id, aksi: "AUTH_LOGIN" },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const loginHistory = logs.map((log) => {
    const detail = (log.detail ?? {}) as Record<string, unknown>;
    return {
      id: log.id,
      nama: request.user.nama,
      role: request.user.role,
      ipAddress: typeof detail.ipAddress === "string" ? detail.ipAddress : "-",
      createdAt: log.createdAt.toISOString(),
      status: detail.status === "GAGAL" ? ("GAGAL" as const) : ("BERHASIL" as const),
    };
  });

  return reply.send({
    ok: true,
    data: {
      total: loginHistory.length,
      loginHistory,
    },
  });
}

export async function meController(request: FastifyRequest, reply: FastifyReply) {
  const user = await prisma.user.findUnique({
    where: { id: request.user.id },
    select: { id: true, email: true, nama: true, role: true, status: true, aktif: true },
  });
  if (!user || !user.aktif || user.status !== "ACTIVE") {
    return reply.status(401).send({ ok: false, message: "Sesi tidak aktif" });
  }
  return reply.send({
    ok: true,
    data: {
      id: user.id,
      email: user.email,
      nama: user.nama,
      role: user.role,
      status: user.status,
      permissions: permissionsForRole(user.role),
    },
  });
}

export async function verifyPinController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { pin } = verifyPinSchema.parse(request.body);
  const valid = await verifyOwnerPin(pin);
  return reply.send({ ok: true, data: { valid } });
}