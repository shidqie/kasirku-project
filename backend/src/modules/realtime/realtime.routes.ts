import { createRealtime, rawSql } from "@neon/realtime/server";
import { FastifyInstance } from "fastify";
import { env } from "../../config/env.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { AppError } from "../../shared/errors.js";

function extractDbName(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    return parsed.pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

export interface LiveProdukRow {
  id: string;
  sku: string;
  nama: string;
  kategori: string;
  satuan: string;
  hargaJual: number;
  stok: number;
}

const produkLiveQuery = () =>
  rawSql<LiveProdukRow>(
    `SELECT id, sku, nama, kategori, satuan, "hargaJual", stok FROM "Produk" WHERE aktif = true ORDER BY nama ASC`,
    []
  );

let cachedRealtime: ReturnType<typeof createRealtime> | null = null;

function getRealtime() {
  if (!env.NEON_REALTIME_SECRET) {
    throw new AppError("NEON_REALTIME_SECRET belum dikonfigurasi", 503, "REALTIME_NOT_CONFIGURED");
  }
  if (!cachedRealtime) {
    cachedRealtime = createRealtime({
      secret: env.NEON_REALTIME_SECRET,
      db: extractDbName(env.DATABASE_URL),
    });
  }
  return cachedRealtime;
}

export async function realtimeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.post("/produk/live", { preHandler: [requirePermissions(PERMISSIONS.produkRead)] }, async (_request, reply) => {
    const rt = getRealtime();
    const sealed = await rt.seal({ query: produkLiveQuery() });
    return reply.send({ ok: true, data: sealed });
  });
}
