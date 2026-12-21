import { FastifyInstance } from "fastify";
import { onProdukUpdated, onTransaksiUpdated } from "../../shared/events.js";
import { prisma } from "../../shared/db.js";
import { hasPermission, permissionsForRole } from "../../shared/permissions.js";

/** Tutup stream SSE sebelum batas timeout serverless Vercel agar tidak error 300s. */
const STREAM_MAX_MS = 55_000;
const PING_INTERVAL_MS = 20_000;
const RECONNECT_MS = 2_000;

function canStream(
  jwtApp: FastifyInstance,
  token: string | undefined,
  permission: string
): Promise<boolean> {
  if (!token) return Promise.resolve(false);
  return (async () => {
    try {
      const payload = jwtApp.jwt.verify<{ id: string; tokenVersion?: number }>(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.id },
        select: { role: true, aktif: true, status: true, tokenVersion: true },
      });
      if (!user || !user.aktif || user.status !== "ACTIVE") return false;
      if (payload.tokenVersion !== undefined && user.tokenVersion !== payload.tokenVersion) {
        return false;
      }
      return hasPermission(permissionsForRole(user.role), permission);
    } catch {
      return false;
    }
  })();
}

/**
 * Server-Sent Events untuk update otomatis transaksi & produk.
 *
 * Publik terhadap hook `authenticate` karena EventSource di browser tidak bisa
 * mengirim header Authorization; JWT dikirim lewat query `?token=`.
 * Stream ditutup rapi sebelum batas timeout Vercel, lalu browser otomatis reconnect.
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

    const safeWrite = (chunk: string) => {
      if (!reply.raw.writableEnded) reply.raw.write(chunk);
    };

    safeWrite(`retry: ${RECONNECT_MS}\n: connected\n\n`);

    let closed = false;
    const unsubscribe = onTransaksiUpdated((event) => {
      safeWrite(`event: transaksi.updated\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const ping = setInterval(() => safeWrite(": ping\n\n"), PING_INTERVAL_MS);
    const maxTimer = setTimeout(() => cleanup(true), STREAM_MAX_MS);

    const cleanup = (endResponse: boolean) => {
      if (closed) return;
      closed = true;
      clearInterval(ping);
      clearTimeout(maxTimer);
      unsubscribe();
      if (endResponse && !reply.raw.writableEnded) {
        reply.raw.end();
      }
    };

    request.raw.on("close", () => cleanup(false));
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

    const safeWrite = (chunk: string) => {
      if (!reply.raw.writableEnded) reply.raw.write(chunk);
    };

    safeWrite(`retry: ${RECONNECT_MS}\n: connected\n\n`);

    let closed = false;
    const unsubscribe = onProdukUpdated((event) => {
      safeWrite(`event: produk.updated\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const ping = setInterval(() => safeWrite(": ping\n\n"), PING_INTERVAL_MS);
    const maxTimer = setTimeout(() => cleanup(true), STREAM_MAX_MS);

    const cleanup = (endResponse: boolean) => {
      if (closed) return;
      closed = true;
      clearInterval(ping);
      clearTimeout(maxTimer);
      unsubscribe();
      if (endResponse && !reply.raw.writableEnded) {
        reply.raw.end();
      }
    };

    request.raw.on("close", () => cleanup(false));
    return reply;
  });
}
