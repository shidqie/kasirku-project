import { FastifyReply, FastifyRequest } from "fastify";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.service.js";

export async function listNotificationsController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const data = await listNotifications(request.user.id);
  return reply.send({ ok: true, data });
}

export async function readNotificationController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  await markNotificationRead(request.user.id, request.params.id);
  return reply.send({ ok: true, data: { id: request.params.id, isRead: true } });
}

export async function readAllNotificationsController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const jumlah = await markAllNotificationsRead(request.user.id);
  return reply.send({ ok: true, data: { jumlah } });
}
