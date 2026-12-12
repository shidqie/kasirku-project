import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { formatPembayaranConfig } from "../pengaturan/pengaturan.service.js";

export async function qrisRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/config", async (_request, reply) => {
    const data = await formatPembayaranConfig();
    return reply.send({ ok: true, data });
  });
}
