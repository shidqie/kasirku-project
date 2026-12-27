import type { IncomingMessage, ServerResponse } from "node:http";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { registerRateLimit } from "./middleware/rate-limit.js";
import { adminRegistrationsRoutes } from "./modules/admin-registrations/admin-registrations.routes.js";
import { auditRoutes } from "./modules/audit/audit.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { backupRoutes } from "./modules/backup/backup.routes.js";
import { notificationsRoutes } from "./modules/notifications/notifications.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { dokumenStokRoutes } from "./modules/dokumen-stok/dokumen-stok.routes.js";
import { hargaRoutes } from "./modules/harga/harga.routes.js";
import { laporanRoutes } from "./modules/laporan/laporan.routes.js";
import { pelangganRoutes } from "./modules/pelanggan/pelanggan.routes.js";
import { paymentsRoutes } from "./modules/payments/payments.routes.js";
import { paymentsWebhookRoutes } from "./modules/payments/payments.webhook.routes.js";
import { ownerRoutes } from "./modules/owner/owner.routes.js";
import { pengaturanRoutes } from "./modules/pengaturan/pengaturan.routes.js";
import { piutangRoutes } from "./modules/piutang/piutang.routes.js";
import { produkRoutes } from "./modules/produk/produk.routes.js";
import { promoRoutes } from "./modules/promo/promo.routes.js";
import { qrisRoutes } from "./modules/qris/qris.routes.js";
import { realtimeRoutes } from "./modules/realtime/realtime.routes.js";
import { realtimeStreamRoutes } from "./modules/realtime/realtime.stream.routes.js";
import { scanSessionRoutes } from "./modules/scan-session/scan-session.routes.js";
import { stokRoutes } from "./modules/stok/stok.routes.js";
import { storageRoutes } from "./modules/storage/storage.routes.js";
import { supplierRoutes } from "./modules/supplier/supplier.routes.js";
import { syncRoutes } from "./modules/sync/sync.routes.js";
import { transaksiRoutes } from "./modules/transaksi/transaksi.routes.js";
import { usersRoutes } from "./modules/users/users.routes.js";

export async function buildApp() {
  const app = Fastify({ logger: env.NODE_ENV === "development" });

  const allowedOrigins = Array.from(
    new Set([
      "http://localhost:5173",
      "https://www.tokogagan.biz.id",
      ...env.CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean),
    ])
  );

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
  });

  await app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  await registerRateLimit(app);
  app.setErrorHandler(errorHandler);

  app.get("/api/health", async () => ({
    ok: true,
    service: "kasirku-backend",
    timestamp: new Date().toISOString(),
  }));

  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(notificationsRoutes, { prefix: "/api/notifications" });
  await app.register(adminRegistrationsRoutes, {
    prefix: "/api/admin/registrations",
  });
  await app.register(ownerRoutes, { prefix: "/api/owner" });
  await app.register(usersRoutes, { prefix: "/api/users" });
  await app.register(produkRoutes, { prefix: "/api/produk" });
  await app.register(hargaRoutes, { prefix: "/api/harga" });
  await app.register(stokRoutes, { prefix: "/api/stok" });
  await app.register(supplierRoutes, { prefix: "/api/supplier" });
  await app.register(dokumenStokRoutes, { prefix: "/api/dokumen-stok" });
  await app.register(pelangganRoutes, { prefix: "/api/pelanggan" });
  await app.register(paymentsRoutes, { prefix: "/api/payments" });
  await app.register(paymentsWebhookRoutes, { prefix: "/api/payments" });
  await app.register(pengaturanRoutes, { prefix: "/api/pengaturan" });
  await app.register(piutangRoutes, { prefix: "/api/piutang" });
  await app.register(transaksiRoutes, { prefix: "/api/transaksi" });
  await app.register(promoRoutes, { prefix: "/api/promo" });
  await app.register(qrisRoutes, { prefix: "/api/qris" });
  await app.register(laporanRoutes, { prefix: "/api/laporan" });
  await app.register(dashboardRoutes, { prefix: "/api/dashboard" });
  await app.register(syncRoutes, { prefix: "/api/sync" });
  await app.register(auditRoutes, { prefix: "/api/audit" });
  await app.register(backupRoutes, { prefix: "/api/backup" });
  await app.register(storageRoutes, { prefix: "/api/storage" });
  await app.register(realtimeRoutes, { prefix: "/api/realtime" });
  await app.register(realtimeStreamRoutes, { prefix: "/api/realtime" });
  await app.register(scanSessionRoutes, { prefix: "/api/scan-session" });

  return app;
}

// Handler Vercel
let appPromise: ReturnType<typeof buildApp> | undefined;

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse
) {
  appPromise ??= buildApp().then(async (app) => {
    await app.ready();
    return app;
  });

  const app = await appPromise;
  app.server.emit("request", request, response);
}