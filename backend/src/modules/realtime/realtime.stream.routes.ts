import { FastifyInstance } from "fastify";
import { onTransaksiUpdated } from "../../shared/events.js";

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
    try {
      app.jwt.verify(token);
    } catch {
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
}
