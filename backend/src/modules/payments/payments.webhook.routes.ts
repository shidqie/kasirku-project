import { createHmac, timingSafeEqual } from "node:crypto";
import { FastifyInstance } from "fastify";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { settleQrisSchema } from "./payments.schema.js";
import { settleQrisResult } from "./payments.service.js";

/**
 * Endpoint settlement QRIS dari provider (webhook).
 *
 * Publik (tanpa JWT) tetapi wajib tanda tangan HMAC-SHA256. Kontrak tanda tangan
 * agar tidak bergantung pada urutan key JSON:
 *   signature = HMAC_SHA256(QRIS_HMAC_SECRET, `${referensiProvider}:${nominal}:${status}`)
 * dikirim di header `x-qris-signature` (hex). Provider nyata tinggal menyesuaikan.
 */
function verifySignature(input: {
  referensiProvider: string;
  nominal: number;
  status: string;
  signature: string | undefined;
}) {
  const provided = input.signature;
  if (!provided) {
    throw new AppError("Tanda tangan QRIS tidak ada.", 401, "SIGNATURE_REQUIRED");
  }
  const expected = createHmac("sha256", env.QRIS_HMAC_SECRET)
    .update(`${input.referensiProvider}:${input.nominal}:${input.status}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AppError("Tanda tangan QRIS tidak valid.", 401, "INVALID_SIGNATURE");
  }
}

export async function paymentsWebhookRoutes(app: FastifyInstance) {
  app.post("/qris/settle", async (request, reply) => {
    const body = settleQrisSchema.parse(request.body);
    verifySignature({
      referensiProvider: body.referensiProvider,
      nominal: body.nominal,
      status: body.status,
      signature: request.headers["x-qris-signature"] as string | undefined,
    });

    const result = await settleQrisResult(body);
    return reply.send({
      ok: true,
      data: result.payment,
      orphan: result.orphan,
      unchanged: result.unchanged,
    });
  });
}
