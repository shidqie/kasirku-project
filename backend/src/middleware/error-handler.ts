import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AppError } from "../shared/errors.js";

export function errorHandler(
  error: FastifyError | Error,
  _request: FastifyRequest,
  reply: FastifyReply
) {
  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      ok: false,
      code: error.code,
      message: error.message,
      details: error.details,
    });
  }

  if (error instanceof ZodError) {
    return reply.status(400).send({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Data input tidak valid",
      details: error.flatten().fieldErrors,
    });
  }

  const statusCode = (error as FastifyError).statusCode ?? 500;
  return reply.status(statusCode).send({
    ok: false,
    code: "INTERNAL_ERROR",
    message:
      statusCode >= 500
        ? "Terjadi kesalahan internal pada server"
        : error.message,
  });
}
