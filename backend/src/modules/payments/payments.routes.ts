import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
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

  app.post("/qris", { preHandler: [requirePermissions(PERMISSIONS.qrisCreate)] }, async (request, reply) => {
    const { transactionId } = createQrisPaymentSchema.parse(request.body);
    const payment = await createOrReuseQrisPayment(transactionId, request.user.id);
    return reply.status(201).send({ ok: true, data: payment });
  });

  app.get("/qris/waiting", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, async (request, reply) => {
    assertVerifierRole(request.user.role);
    const list = await listWaitingVerificationPayments();
    return reply.send({ ok: true, data: list });
  });

  app.get("/qris/orphan", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, async (request, reply) => {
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
  app.post("/:paymentId/tautkan", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, tautkanHandler);
  // Alias lama yang dipakai frontend sebelum kontrak ini.
  app.post("/qris/:paymentId/tautkan", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, tautkanHandler);

  app.get("/qris/history", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, async (request, reply) => {
    assertVerifierRole(request.user.role);
    const { status, limit } = historyQuerySchema.parse(request.query);
    const list = await listPaymentHistory(status, limit);
    return reply.send({ ok: true, data: list });
  });

  app.get("/qris/:paymentId", { preHandler: [requirePermissions(PERMISSIONS.transaksiRead)] }, async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const detail = await getPaymentDetail(paymentId, request.user);
    return reply.send({ ok: true, data: detail });
  });

  app.post("/qris/:paymentId/proof", { preHandler: [requirePermissions(PERMISSIONS.qrisCreate)] }, async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const body = uploadProofSchema.parse(request.body);
    const updated = await uploadQrisProof(paymentId, request.user, body);
    return reply.send({ ok: true, data: updated });
  });

  app.post("/qris/:paymentId/verify", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const result = await verifyQrisPayment(paymentId, request.user);
    return reply.send({ ok: true, data: result });
  });

  app.post("/qris/:paymentId/reject", { preHandler: [requirePermissions(PERMISSIONS.qrisVerify)] }, async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    const { reason } = rejectPaymentSchema.parse(request.body);
    const updated = await rejectQrisPayment(paymentId, request.user, reason);
    return reply.send({ ok: true, data: updated });
  });
}
