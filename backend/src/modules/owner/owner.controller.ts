import { FastifyReply, FastifyRequest } from "fastify";
import { env } from "../../config/env.js";
import { createKasbonSchema, editKasbonSchema } from "../piutang/piutang.schema.js";
import {
  ownerBatalSchema,
  ownerBonParamSchema,
  ownerHargaSchema,
  ownerItemParamSchema,
  ownerLoginSchema,
} from "./owner.schema.js";
import {
  batalOwnerKasbon,
  createOwnerKasbon,
  editOwnerKasbon,
  getOwnerPiutangDetail,
  listOwnerPelanggan,
  listOwnerPiutang,
  listOwnerRiwayatKasbon,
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

export async function ownerListRiwayatKasbonController(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const bon = await listOwnerRiwayatKasbon();
  return reply.send({ ok: true, data: { bon } });
}

export async function ownerDetailPiutangController(
  request: FastifyRequest<{ Params: { pelangganId: string } }>,
  reply: FastifyReply
) {
  const data = await getOwnerPiutangDetail(request.params.pelangganId);
  return reply.send({ ok: true, data });
}

export async function ownerListPelangganController(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const pelanggan = await listOwnerPelanggan();
  return reply.send({ ok: true, data: { pelanggan } });
}

export async function ownerCreateKasbonController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const input = createKasbonSchema.parse(request.body);
  const data = await createOwnerKasbon(input, request.user.id);
  return reply.status(201).send({ ok: true, data });
}

export async function ownerEditKasbonController(
  request: FastifyRequest<{ Params: { bonId: string } }>,
  reply: FastifyReply
) {
  const { bonId } = ownerBonParamSchema.parse(request.params);
  const input = editKasbonSchema.parse(request.body);
  const data = await editOwnerKasbon(bonId, input, request.user.id);
  return reply.send({ ok: true, data });
}

export async function ownerBatalKasbonController(
  request: FastifyRequest<{ Params: { bonId: string }; Body: { alasan?: string } }>,
  reply: FastifyReply
) {
  const { bonId } = ownerBonParamSchema.parse(request.params);
  const { alasan } = ownerBatalSchema.parse(request.body ?? {});
  const data = await batalOwnerKasbon(bonId, request.user.id, alasan);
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
