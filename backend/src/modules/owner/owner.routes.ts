import { FastifyInstance } from "fastify";
import { authenticateOwner } from "./owner.middleware.js";
import {
  ownerDetailPiutangController,
  ownerListPiutangController,
  ownerLoginController,
  ownerUpdateHargaController,
} from "./owner.controller.js";

export async function ownerRoutes(app: FastifyInstance) {
  app.post(
    "/login",
    {
      config: {
        // Batas kasar per IP. Kunci PIN yang sebenarnya ditangani owner.service
        // (5 percobaan salah per IP + per akun, lalu 429 selama 15 menit).
        rateLimit: { max: 30, timeWindow: "15 minutes" },
      },
    },
    ownerLoginController
  );

  app.get(
    "/piutang",
    { preHandler: [authenticateOwner] },
    ownerListPiutangController
  );

  app.get<{ Params: { pelangganId: string } }>(
    "/piutang/:pelangganId",
    { preHandler: [authenticateOwner] },
    ownerDetailPiutangController
  );

  app.patch<{ Params: { itemId: string } }>(
    "/piutang/items/:itemId",
    { preHandler: [authenticateOwner] },
    ownerUpdateHargaController
  );
}
