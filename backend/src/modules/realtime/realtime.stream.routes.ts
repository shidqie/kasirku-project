import { FastifyInstance } from "fastify";
import { onProdukUpdated, onTransaksiUpdated } from "../../shared/events.js";
import { prisma } from "../../shared/db.js";
import { hasPermission, permissionsForRole } from "../../shared/permissions.js";

function canStream(jwtApp: FastifyInstance, token: string | undefined, permission: string): Promise<boolean> {
  if (!token) return Promise.resolve(false);
  return (async () => {
  try {
    const payload = jwtApp.jwt.verify<{ id: string; tokenVersion?: number }>(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { role: true, aktif: true, status: true, tokenVersion: true },
    });
    if (!user || !user.aktif || user.status !== "ACTIVE") return false;
    if (payload.tokenVersion !== undefined && user.tokenVersion !== payload.tokenVersion) return false;
    return hasPermission(permissionsForRole(user.role), permission);
  } catch {
    return false;
  }
  })();
}

/**
 * Server-Sent Events untuk update status transaksi.
 *
 * Publik terhadap hook `authenticate` karena EventSource di browser tidak bisa
 * mengirim header Authorization; JWT dikirim lewat query `?token=`.
 */
export async function realtimeStreamRoutes(app: FastifyInstance) {
  app.get("/transaksi/stream", async (request, reply) => {
    const token = (request.query as { token?: string }).token;
    if (!token) {
      return reply.status(401).send({ ok: false, message: "Token wajib diisi" });
    }
    if (!(await canStream(app, token, "transaksi.read"))) {
      return reply.status(401).send({ ok: false, message: "Sesi tidak valid" });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    reply.raw.write(": connected\n\n");

    const unsubscribe = onTransaksiUpdated((event) => {
      reply.raw.write(`event: transaksi.updated\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const ping = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);

    request.raw.on("close", () => {
      clearInterval(ping);
      unsubscribe();
    });

    return reply;
  });
  app.get("/produk/stream", async (request, reply) => {
    const token = (request.query as { token?: string }).token;
    if (!token) {
      return reply.status(401).send({ ok: false, message: "Token wajib diisi" });
    }
    if (!(await canStream(app, token, "produk.read"))) {
      return reply.status(401).send({ ok: false, message: "Sesi tidak valid" });
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    reply.raw.write(": connected\n\n");

    const unsubscribe = onProdukUpdated((event) => {
      reply.raw.write(`event: produk.updated\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const ping = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);

    request.raw.on("close", () => {
      clearInterval(ping);
      unsubscribe();
    });

    return reply;
  });

}
