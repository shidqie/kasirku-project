import { FastifyReply, FastifyRequest } from "fastify";
import {
  listRegistrations,
  approveRegistration,
  getRegistration,
  rejectRegistration,
} from "./admin-registrations.service.js";
import {
  listRegistrationsQuerySchema,
  rejectRegistrationSchema,
} from "./admin-registrations.schema.js";

export async function listRegistrationsController(
  request: FastifyRequest<{ Querystring: { status?: string } }>,
  reply: FastifyReply
) {
  const query = listRegistrationsQuerySchema.parse(request.query);
  const data = await listRegistrations(query.status);
  return reply.send({ ok: true, data });
}

export async function detailRegistrationController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const data = await getRegistration(request.params.id);
  return reply.send({ ok: true, data });
}

export async function approveRegistrationController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const data = await approveRegistration(request.params.id, request.user.id);
  return reply.send({
    ok: true,
    message: "Pendaftaran disetujui.",
    data,
  });
}

export async function rejectRegistrationController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { reason } = rejectRegistrationSchema.parse(request.body);
  const data = await rejectRegistration(
    request.params.id,
    request.user.id,
    reason
  );
  return reply.send({
    ok: true,
    message: "Pendaftaran ditolak.",
    data,
  });
}
