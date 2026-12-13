import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../../shared/db.js";
import { ConflictError } from "./errors.js";

interface IdempotencyOptions {
  timeoutSeconds?: number; // Default 30 days
}

export function idempotencyMiddleware(options: IdempotencyOptions = {}) {
  const timeout = options.timeoutSeconds ?? 30 * 24 * 60 * 60; // 30 days

  return async (request: FastifyRequest, reply: FastifyReply) => {
    const idempotencyKey = request.headers["idempotency-key"] as string;

    // If no idempotency key, proceed normally
    if (!idempotencyKey) {
      return;
    }

    try {
      // Extract userId from JWT token (already authenticated by preHandler)
      const userId = (request as any).user?.id;
      if (!userId) {
        return;
      }

      // Calculate request hash from method + normalized path + body
      const method = request.method as string;
      const normalizedPath = request.url.split("?")[0].toLowerCase();
      const body = request.body ? JSON.stringify(request.body) : "";
      const requestHash = `${method}:${normalizedPath}:${body}`;

      // Check if there's a cached response for this key + user
      const existing = await prisma.idempotencyKey.findFirst({
        where: {
          key: idempotencyKey,
          userId: userId,
        },
        include: {
          user: true,
        },
      });

      if (existing && existing.requestHash === requestHash) {
        // Return cached response - same request, return same response
        if (existing.responseStatus && existing.responseBody) {
          const body = typeof existing.responseBody === "string"
            ? existing.responseBody
            : JSON.stringify(existing.responseBody);
          return reply.status(existing.responseStatus).send({
            ok: true,
            data: JSON.parse(body),
          });
        }
        return reply.status(200).send({ ok: true });
      }

      // If key exists but with different hash, reject
      if (existing && existing.requestHash !== requestHash) {
        throw new ConflictError("Idempotency-Key dipakai untuk permintaan lain");
      }

      // No existing entry - we'll store the response after the request is processed
      // Attach the key and hash to the request for later storage
      ;(request as any).idempotencyKey = idempotencyKey;
      ;(request as any).requestHash = requestHash;

    } catch (err) {
      if (err instanceof ConflictError) {
        return reply.status(422).send({
          ok: false,
          error: "Idempotency-Key dipakai untuk permintaan lain",
        });
      }
      // Other errors: continue processing, will store after success
    }
  };
}
