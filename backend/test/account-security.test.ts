import { beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import bcrypt from "bcryptjs";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/shared/db.js", () => ({ prisma: db }));
vi.mock("../src/middleware/authenticate.js", () => ({
  authenticate: async (request: { user: unknown; headers: Record<string, string> }) => {
    request.user = { id: "user-1", role: request.headers["x-test-role"] ?? "OWNER" };
  },
}));

import { accountSecurityRoutes } from "../src/modules/auth/account-security.routes.js";
import { errorHandler } from "../src/middleware/error-handler.js";

async function makeApp() {
  const app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(accountSecurityRoutes, { prefix: "/api/auth" });
  return app;
}

describe("Keamanan akun", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    db.user.findUnique.mockResolvedValue({
      id: "user-1", passwordHash: await bcrypt.hash("Password123", 4),
      pinOwnerHash: null, tokenVersion: 2, aktif: true, status: "ACTIVE",
    });
    db.user.updateMany.mockResolvedValue({ count: 1 });
    db.auditLog.create.mockResolvedValue({});
    db.$transaction.mockImplementation(async (fn) => fn(db));
  });

  it("menolak PIN untuk bukan pemilik", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/set-pin",
      headers: { "x-test-role": "KASIR" },
      payload: { password: "Password123", pinBaru: "1234", pinKonfirmasi: "1234" } });
    expect(res.statusCode).toBe(403);
    expect(db.user.updateMany).not.toHaveBeenCalled();
    await app.close();
  });

  it("menolak password lama yang salah", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/change-password",
      payload: { passwordLama: "salah", passwordBaru: "Password456", passwordKonfirmasi: "Password456" } });
    expect(res.statusCode).toBe(400);
    expect(db.user.updateMany).not.toHaveBeenCalled();
    await app.close();
  });

  it("menyimpan hash PIN setelah password diverifikasi", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/set-pin",
      payload: { password: "Password123", pinBaru: "1234", pinKonfirmasi: "1234" } });
    expect(res.statusCode).toBe(200);
    const update = db.user.updateMany.mock.calls[0][0];
    expect(await bcrypt.compare("1234", update.data.pinOwnerHash)).toBe(true);
    expect(update.data.pinOwnerHash).not.toBe("1234");
    await app.close();
  });

  it("mengganti password dan mencabut sesi lama", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/change-password",
      payload: { passwordLama: "Password123", passwordBaru: "Password456", passwordKonfirmasi: "Password456" } });
    expect(res.statusCode).toBe(200);
    const update = db.user.updateMany.mock.calls[0][0];
    expect(update.data.tokenVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare("Password456", update.data.passwordHash)).toBe(true);
    await app.close();
  });
});
