import { FastifyInstance } from "fastify";
import { Role } from "@prisma/client";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { ForbiddenError } from "../../shared/errors.js";
import { authenticateOwner } from "./owner.middleware.js";
import {
  ownerBatalKasbonController,
  ownerCreateKasbonController,
  ownerDetailPiutangController,
  ownerEditKasbonController,
  ownerLinkController,
  ownerListPelangganController,
  ownerListPiutangController,
  ownerListRiwayatKasbonController,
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

  // Link rahasia hanya boleh dilihat admin/owner yang berizin mengelola pengguna.
  app.get(
    "/link",
    {
      preHandler: [
        authenticate,
        requirePermissions(PERMISSIONS.penggunaRead),
        async (request) => {
          if (request.user.role !== Role.OWNER && request.user.role !== Role.ADMIN) {
            throw new ForbiddenError("Link owner hanya dapat dilihat oleh Admin atau Owner.");
          }
        },
      ],
    },
    ownerLinkController
  );

  app.get(
    "/piutang",
    { preHandler: [authenticateOwner] },
    ownerListPiutangController
  );

  app.get(
    "/pelanggan",
    { preHandler: [authenticateOwner] },
    ownerListPelangganController
  );

  app.post(
    "/piutang",
    { preHandler: [authenticateOwner] },
    ownerCreateKasbonController
  );

  app.get(
    "/piutang/riwayat",
    { preHandler: [authenticateOwner] },
    ownerListRiwayatKasbonController
  );

  app.get<{ Params: { pelangganId: string } }>(
    "/piutang/:pelangganId",
    { preHandler: [authenticateOwner] },
    ownerDetailPiutangController
  );

  app.patch<{ Params: { bonId: string } }>(
    "/piutang/bon/:bonId",
    { preHandler: [authenticateOwner] },
    ownerEditKasbonController
  );

  app.delete<{ Params: { bonId: string }; Body: { alasan?: string } }>(
    "/piutang/bon/:bonId",
    { preHandler: [authenticateOwner] },
    ownerBatalKasbonController
  );

  app.patch<{ Params: { itemId: string } }>(
    "/piutang/items/:itemId",
    { preHandler: [authenticateOwner] },
    ownerUpdateHargaController
  );
}
