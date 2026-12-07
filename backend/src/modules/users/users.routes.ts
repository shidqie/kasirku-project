import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";

export async function usersRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [authorize(["users:read"])] }, async (_req, reply) => {
    const users = await prisma.user.findMany({
      select: { id: true, nama: true, email: true, role: true, aktif: true, permissions: true },
    });
    return reply.send({ ok: true, data: users });
  });
}
