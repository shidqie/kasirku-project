import { FastifyInstance } from "fastify";
import { prisma } from "../../shared/db.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";

export async function auditRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", { preHandler: [requirePermissions(PERMISSIONS.auditRead)] }, async (_req, reply) => {
    const logs = await prisma.auditLog.findMany({
      take: 50,
      orderBy: { createdAt: "desc" },
    });
    return reply.send({ ok: true, data: logs });
  });
}
