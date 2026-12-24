import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { StatusPiutang } from "@prisma/client";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import {
  batalKasbonController,
  createKasbonController,
  editKasbonController,
  detailPiutangController,
  exportPiutangController,
  listPiutangController,
  listRiwayatBonController,
  listRiwayatPembayaranController,
  payPiutangController,
  uploadBuktiPembayaranController,
} from "./piutang.controller.js";

export async function piutangRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get<{ Querystring: { search?: string; status?: StatusPiutang } }>(
    "/",
    { preHandler: [requirePermissions(PERMISSIONS.piutangRead)] },
    listPiutangController
  );
  app.get(
    "/riwayat",
    { preHandler: [requirePermissions(PERMISSIONS.piutangRead)] },
    listRiwayatBonController
  );
  app.get(
    "/pembayaran/riwayat",
    { preHandler: [requirePermissions(PERMISSIONS.piutangRead)] },
    listRiwayatPembayaranController
  );
  app.post("/", { preHandler: [requirePermissions(PERMISSIONS.piutangCreate)] }, createKasbonController);
  app.patch<{ Params: { id: string } }>(
    "/bon/:id", { preHandler: [requirePermissions(PERMISSIONS.piutangCreate)] }, editKasbonController
  );
  app.post<{ Params: { id: string }; Body: { alasan?: string } }>(
    "/bon/:id/batal",
    { preHandler: [requirePermissions(PERMISSIONS.piutangCreate)] },
    batalKasbonController
  );
  app.post<{ Params: { pembayaranId: string } }>(
    "/pembayaran/:pembayaranId/bukti",
    { preHandler: [requirePermissions(PERMISSIONS.piutangPay)] },
    uploadBuktiPembayaranController
  );
  app.get<{ Params: { pelangganId: string } }>(
    "/:pelangganId",
    { preHandler: [requirePermissions(PERMISSIONS.piutangRead)] },
    detailPiutangController
  );
  app.post<{ Params: { pelangganId: string } }>(
    "/:pelangganId/bayar",
    { preHandler: [requirePermissions(PERMISSIONS.piutangPay)] },
    payPiutangController
  );
  app.get<{
    Params: { pelangganId: string };
    Querystring: { format?: "csv" | "pdf" };
  }>(
    "/:pelangganId/export",
    { preHandler: [requirePermissions(PERMISSIONS.piutangRead)] },
    exportPiutangController
  );
}
