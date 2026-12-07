import { FastifyReply, FastifyRequest } from "fastify";
import { enforceEmailRateLimit } from "../../middleware/rate-limit.js";
import {
  forgotPasswordSchema,
  googleLoginSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyPinSchema,
} from "./auth.schema.js";
import {
  loginWithGoogle,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
  validateUserCredentials,
} from "./auth.service.js";
import { verifyOwnerPin } from "./pin-owner.service.js";

export async function loginController(request: FastifyRequest, reply: FastifyReply) {
  const parsed = loginSchema.parse(request.body);
  const user = await validateUserCredentials(parsed);
  const token = await reply.jwtSign(user, { expiresIn: "7d" });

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
  const user = await registerUser(parsed);
  const token = await reply.jwtSign(user, { expiresIn: "7d" });

  return reply.status(201).send({
    ok: true,
    data: {
      token,
      user,
    },
  });
}

export async function googleLoginController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const { idToken } = googleLoginSchema.parse(request.body);
  // loginWithGoogle mengembalikan { user, isNew }; isNew true jika akun baru dibuat
  const { user, isNew } = await loginWithGoogle(idToken);
  const token = await reply.jwtSign(user, { expiresIn: "7d" });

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

export async function meController(request: FastifyRequest, reply: FastifyReply) {
  return reply.send({
    ok: true,
    data: request.user,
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