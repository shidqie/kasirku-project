import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  createQrisPaymentSchema,
  historyQuerySchema,
  rejectPaymentSchema,
  tautkanPaymentSchema,
  uploadProofSchema,
} from "./payments.schema.js";
import {
  assertVerifierRole,
  createOrReuseQrisPayment,
  getPaymentDetail,
  listOrphanPayments,
  listPaymentHistory,
  listWaitingVerificationPayments,
  rejectQrisPayment,
  tautkanPembayaran,
  uploadQrisProof,
  verifyQrisPayment,
} from "./payments.service.js";

export async function paymentsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.post("/qris", async (request, reply) => {
    const { transactionId } = createQrisPaymentSchema.parse(request.body);
    const payment = await createOrReuseQrisPayment(transactionId, request.user.id);
    return reply.status(201).send({ ok: true, data: payment });
  });

  app.get("/qris/waiting", async (request, reply) => {
    assertVerifierRole(request.user.role);
    const list = await listWaitingVerificationPayments();
    return reply.send({ ok: true, data: list });
  });

  app.get("/qris/orphan", async (request, reply) => {
    assertVerifierRole(request.user.role);
    const list = await listOrphanPayments();
    return reply.send({ ok: true, data: list });
  });

  const tautkanHandler = async (
    request: FastifyRequest,
    reply: FastifyReply
  ) => {
    assertVerifierRole(request.user.role);
    const { paymentId } = request.params as { paymentId: string };
    const { transaksiId } = tautkanPaymentSchema.parse(request.body);
    const data = await tautkanPembayaran(paymentId, transaksiId, request.user.id);
    return reply.send({ ok: true, data });
  };

  // Kontrak utama: /api/payments/:id/tautkan
  app.post("/:paymentId/tautkan", tautkanHandler);
  // Alias lama yang dipakai frontend sebelum kontrak ini.
  app.post("/qris/:paymentId/tautkan", tautkanHandler);

  app.get("/qris/history", async (request, reply) => {
    assertVerifierRole(request.user.role);
    const { status, limit } = historyQuerySchema.parse(request.query);
    const list = await listPaymentHistory(status, limit);
    return reply.send({ ok: true, data: list });
  });

  app.get("/qris/:paymentId", async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const detail = await getPaymentDetail(paymentId, request.user);
    return reply.send({ ok: true, data: detail });
  });

  app.post("/qris/:paymentId/proof", async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const body = uploadProofSchema.parse(request.body);
    const updated = await uploadQrisProof(paymentId, request.user, body);
    return reply.send({ ok: true, data: updated });
  });

  app.post("/qris/:paymentId/verify", async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const result = await verifyQrisPayment(paymentId, request.user);
    return reply.send({ ok: true, data: result });
  });

  app.post("/qris/:paymentId/reject", async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const { reason } = rejectPaymentSchema.parse(request.body);
    const updated = await rejectQrisPayment(paymentId, request.user, reason);
    return reply.send({ ok: true, data: updated });
  });
}
