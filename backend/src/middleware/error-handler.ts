import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AppError } from "../shared/errors.js";

const PRISMA_CONNECTION_CODES = new Set(["P1001", "P1002", "P1008", "P1017"]);

export function errorHandler(
  error: FastifyError | Error,
  _request: FastifyRequest,
  reply: FastifyReply
) {
  if (error instanceof AppError) {
    // BARU: AppError dengan status 500 ke atas juga dicetak
    if (error.statusCode >= 500) {
      console.error("Penyebab error 500:", error);
    }

    const body: Record<string, unknown> = {
      ok: false,
      code: error.code,
      message: error.message,
      details: error.details,
    };

    // Alasan penolakan akun ditampilkan langsung oleh halaman login.
    if (
      error.details &&
      typeof error.details === "object" &&
      "reason" in error.details
    ) {
      body.reason = (error.details as { reason?: unknown }).reason;
    }

    return reply.status(error.statusCode).send(body);
  }

  if (error instanceof ZodError) {
    return reply.status(400).send({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Data input tidak valid",
      details: error.flatten().fieldErrors,
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2028") {
      console.error("Prisma transaction timeout (P2028):", error.message);
      return reply.status(503).send({
        ok: false,
        code: "DB_TIMEOUT",
        message: "Server sedang sibuk memproses transaksi. Silakan klik simpan kembali.",
      });
    }
    if (error.code === "P2002") {
      return reply.status(409).send({
        ok: false,
        code: "DUPLICATE_DATA",
        message: "Nomor transaksi atau data bentrok. Silakan klik simpan kembali.",
      });
    }
    if (PRISMA_CONNECTION_CODES.has(error.code)) {
      console.error(`Prisma connection error (${error.code}):`, error.message);
      return reply.status(503).send({
        ok: false,
        code: "DB_CONNECTION_ERROR",
        message: "Koneksi database terputus sementara. Silakan klik simpan kembali.",
      });
    }
  }

  const statusCode = (error as FastifyError).statusCode ?? 500;

  // BARU: cetak penyebab asli ke terminal backend (tidak dikirim ke browser)
  if (statusCode >= 500) {
    console.error("Penyebab error 500:", error);
  }

  return reply.status(statusCode).send({
    ok: false,
    code: "INTERNAL_ERROR",
    message:
      statusCode >= 500
        ? "Terjadi kesalahan internal pada server"
        : error.message,
  });
}