import { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../../config/env.js";
import { authenticate } from "../../middleware/authenticate.js";
import { verifyHmacSha256 } from "../../shared/hmac.js";
import { ForbiddenError } from "../../shared/errors.js";

export async function qrisRoutes(app: FastifyInstance) {
  app.post("/intent", { preHandler: [authenticate] }, async (request, reply) => {
    const { nominal, referensi } = z
      .object({ nominal: z.number().int().positive(), referensi: z.string() })
      .parse(request.body);

    return reply.send({
      ok: true,
      data: {
        intentId: `QRIS-${Date.now()}`,
        nominal,
        referensi,
        qrPayload: `000201010212KASIRKU${referensi}${nominal}`,
        status: "PENDING",
      },
    });
  });

  app.post("/webhook", async (request, reply) => {
    const signature = request.headers["x-qris-signature"];
    const raw = JSON.stringify(request.body ?? {});
    if (
      typeof signature !== "string" ||
      !verifyHmacSha256(raw, signature, env.QRIS_HMAC_SECRET)
    ) {
      throw new ForbiddenError("Signature webhook QRIS tidak valid");
    }
    return reply.send({ ok: true, received: true });
  });
}
