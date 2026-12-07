import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  createKasbonController,
  detailPiutangController,
  exportPiutangController,
  listPiutangController,
  payPiutangController,
} from "./piutang.controller.js";

export async function piutangRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", listPiutangController);
  app.post("/", createKasbonController);
  app.get("/:pelangganId", detailPiutangController);
  app.post("/:pelangganId/bayar", payPiutangController);
  app.get("/:pelangganId/export", exportPiutangController);
}
