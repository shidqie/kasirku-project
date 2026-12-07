import { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";

const syncQueueSchema = z.object({
  operations: z.array(
    z.object({
      clientRef: z.string().min(1),
      type: z.enum(["TRANSAKSI", "BAYAR_PIUTANG"]),
      payload: z.record(z.unknown()),
    })
  ),
});

export async function syncRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.post("/queue", async (request, reply) => {
    const { operations } = syncQueueSchema.parse(request.body);
    return reply.send({
      ok: true,
      data: {
        processed: operations.length,
        results: operations.map((op) => ({ clientRef: op.clientRef, status: "ACK" })),
      },
    });
  });
}
