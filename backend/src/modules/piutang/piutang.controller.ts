import { StatusPiutang } from "@prisma/client";
import { FastifyReply, FastifyRequest } from "fastify";
import {
  buktiPembayaranSchema,
  createKasbonSchema,
  editKasbonSchema,
  payPiutangSchema,
} from "./piutang.schema.js";
import {
  batalKasbon,
  createKasbon,
  editKasbon,
  getPiutangDetail,
  listPiutangSummary,
  listRiwayatBon,
  listRiwayatPembayaran,
  payPiutang,
  uploadBuktiPembayaranPiutang,
} from "./piutang.service.js";
import {
  exportPiutangCsv,
  exportPiutangPrintableHtml,
} from "./piutang.export.js";

export async function listPiutangController(
  request: FastifyRequest<{ Querystring: { search?: string; status?: StatusPiutang } }>,
  reply: FastifyReply
) {
  const { search, status } = request.query;
  const data = await listPiutangSummary(search, status);
  return reply.send({ ok: true, data });
}

export async function listRiwayatBonController(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const bon = await listRiwayatBon();
  return reply.send({ ok: true, data: { bon } });
}

export async function listRiwayatPembayaranController(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const pembayaran = await listRiwayatPembayaran();
  return reply.send({ ok: true, data: { pembayaran } });
}

export async function detailPiutangController(
  request: FastifyRequest<{ Params: { pelangganId: string } }>,
  reply: FastifyReply
) {
  const data = await getPiutangDetail(request.params.pelangganId);
  return reply.send({ ok: true, data });
}

export async function createKasbonController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const input = createKasbonSchema.parse(request.body);
  const data = await createKasbon(input, request.user.id);
  return reply.status(201).send({ ok: true, data });
}

export async function payPiutangController(
  request: FastifyRequest<{ Params: { pelangganId: string } }>,
  reply: FastifyReply
) {
  const input = payPiutangSchema.parse(request.body);
  const data = await payPiutang(request.params.pelangganId, input, request.user.id);
  return reply.send({ ok: true, data });
}

export async function exportPiutangController(
  request: FastifyRequest<{
    Params: { pelangganId: string };
    Querystring: { format?: "csv" | "pdf" };
  }>,
  reply: FastifyReply
) {
  const format = request.query.format ?? "csv";
  if (format === "pdf") {
    const html = await exportPiutangPrintableHtml(request.params.pelangganId);
    return reply.type("text/html; charset=utf-8").send(html);
  }
  const csv = await exportPiutangCsv(request.params.pelangganId);
  return reply
    .header("Content-Disposition", `attachment; filename="bon-${request.params.pelangganId}.csv"`)
    .type("text/csv; charset=utf-8")
    .send(csv);
}
export async function uploadBuktiPembayaranController(
  request: FastifyRequest<{ Params: { pembayaranId: string } }>,
  reply: FastifyReply
) {
  const input = buktiPembayaranSchema.parse(request.body);
  const data = await uploadBuktiPembayaranPiutang(
    request.params.pembayaranId,
    input,
    request.user.id
  );
  return reply.send({ ok: true, data });
}

export async function batalKasbonController(
  request: FastifyRequest<{ Params: { id: string }; Body: { alasan?: string } }>,
  reply: FastifyReply
) {
  const data = await batalKasbon(request.params.id, request.user.id, request.body?.alasan);
  return reply.send({ ok: true, data });
}

export async function editKasbonController(
  request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply
) {
  const input = editKasbonSchema.parse(request.body);
  const data = await editKasbon(request.params.id, input, request.user.id);
  return reply.send({ ok: true, data });
}
