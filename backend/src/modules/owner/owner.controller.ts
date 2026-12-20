import { FastifyReply, FastifyRequest } from "fastify";
import { env } from "../../config/env.js";
import {
  ownerHargaSchema,
  ownerItemParamSchema,
  ownerLoginSchema,
} from "./owner.schema.js";
import {
  getOwnerPiutangDetail,
  listOwnerPiutang,
  updateOwnerItemHarga,
  validateOwnerLogin,
} from "./owner.service.js";

export async function ownerLoginController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const input = ownerLoginSchema.parse(request.body);
  const owner = await validateOwnerLogin(input, request.ip);
  const token = await reply.jwtSign(
    { ...owner, scope: "owner-piutang" },
    { expiresIn: env.OWNER_TOKEN_TTL }
  );

  return reply.send({ ok: true, data: { token } });
}

export async function ownerLinkController(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.send({
    ok: true,
    data: {
      path: `/owner/piutang?k=${encodeURIComponent(env.OWNER_PIUTANG_SLUG)}`,
    },
  });
}

export async function ownerListPiutangController(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const pelanggan = await listOwnerPiutang();
  return reply.send({ ok: true, data: { pelanggan } });
}

export async function ownerDetailPiutangController(
  request: FastifyRequest<{ Params: { pelangganId: string } }>,
  reply: FastifyReply
) {
  const data = await getOwnerPiutangDetail(request.params.pelangganId);
  return reply.send({ ok: true, data });
}

export async function ownerUpdateHargaController(
  request: FastifyRequest<{ Params: { itemId: string } }>,
  reply: FastifyReply
) {
  const { itemId } = ownerItemParamSchema.parse(request.params);
  const { harga } = ownerHargaSchema.parse(request.body);
  const data = await updateOwnerItemHarga(itemId, harga, request.user.id);
  return reply.send({ ok: true, data });
}
