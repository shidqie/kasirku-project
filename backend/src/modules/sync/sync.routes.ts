import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import {
  assertPermission,
  requireAnyPermission,
} from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";

const syncQueueSchema = z.object({
  operations: z.array(
    z.object({
      clientRef: z.string().min(1),
      type: z.enum(["TRANSAKSI", "BAYAR_PIUTANG"]),
      payload: z.record(z.string(), z.unknown()),
    })
  ),
});

export async function syncRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // Pemeriksaan koneksi sinkronisasi
  app.get("/health", async () => ({
    ok: true,
    status: "ONLINE",
  }));

  app.post(
    "/queue",
    {
      preHandler: [
        requireAnyPermission(
          PERMISSIONS.transaksiCreate,
          PERMISSIONS.piutangPay
        ),
      ],
    },
    async (request, reply) => {
      const { operations } = syncQueueSchema.parse(request.body);

      for (const op of operations) {
        assertPermission(
          request,
          op.type === "TRANSAKSI"
            ? PERMISSIONS.transaksiCreate
            : PERMISSIONS.piutangPay
        );
      }

      return reply.send({
        ok: true,
        data: {
          processed: operations.length,
          results: operations.map((op) => ({
            clientRef: op.clientRef,
            status: "ACK",
          })),
        },
      });
    }
  );
}