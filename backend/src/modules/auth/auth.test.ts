import { describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import {
  generateVerificationCode,
  hashResetToken,
  timingSafeHashEquals,
} from "./auth.service.js";
import { verifyEmailSchema } from "./auth.schema.js";

describe("Auth helpers & endpoints", () => {
  it("kode verifikasi selalu 6 digit dan skema menolak format lain", () => {
    for (let i = 0; i < 50; i++) {
      expect(generateVerificationCode()).toMatch(/^\d{6}$/);
    }
    expect(() =>
      verifyEmailSchema.parse({ email: "a@example.com", code: "12345" })
    ).toThrow();
    expect(() =>
      verifyEmailSchema.parse({ email: "a@example.com", code: "abcdef" })
    ).toThrow();
    expect(
      verifyEmailSchema.parse({ email: "a@example.com", code: "042917" }).code
    ).toBe("042917");
  });

  it("menghasilkan hash SHA-256 deterministik dan perbandingan waktu-konstan", () => {
    const h1 = hashResetToken("rahasia-123");
    const h2 = hashResetToken("rahasia-123");
    const h3 = hashResetToken("rahasia-456");

    expect(h1).toHaveLength(64);
    expect(timingSafeHashEquals(h1, h2)).toBe(true);
    expect(timingSafeHashEquals(h1, h3)).toBe(false);
  });

  it("POST /api/auth/forgot-password selalu mengembalikan 200 untuk email tak terdaftar dan membatasi 5 req/15m", async () => {
    const app = await buildApp();
    const email = `unknown-${Date.now()}@tokogagan.biz.id`;

    for (let i = 0; i < 5; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/forgot-password",
        payload: { email },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().message).toMatch(/jika email terdaftar/i);
    }

    const limited = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      payload: { email },
    });
    expect(limited.statusCode).toBe(429);
    await app.close();
  });

  it("POST /api/auth/reset-password menolak token tidak valid (400) dan password < 6 karakter (400)", async () => {
    const app = await buildApp();

    const badPass = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: "abc", password: "123" },
    });
    expect(badPass.statusCode).toBe(400);

    const invalidToken = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: "token-palsu-tidak-ada", password: "password123" },
    });
    expect(invalidToken.statusCode).toBe(400);
    expect(invalidToken.json().message).toBe(
      "Link tidak valid atau sudah kedaluwarsa."
    );
    await app.close();
  });

  it("POST /api/auth/google menolak payload kosong dan mengembalikan 401/503 untuk token tak valid", async () => {
    const app = await buildApp();

    const emptyRes = await app.inject({
      method: "POST",
      url: "/api/auth/google",
      payload: {},
    });
    expect(emptyRes.statusCode).toBe(400);

    const invalidRes = await app.inject({
      method: "POST",
      url: "/api/auth/google",
      payload: { idToken: "not-a-valid-google-token" },
    });
    expect([401, 503]).toContain(invalidRes.statusCode);
    await app.close();
  });

  it("CORS mengizinkan https://www.tokogagan.biz.id dan http://localhost:5173", async () => {
    const app = await buildApp();
    for (const origin of ["https://www.tokogagan.biz.id", "http://localhost:5173"]) {
      const res = await app.inject({
        method: "OPTIONS",
        url: "/api/auth/login",
        headers: {
          origin,
          "access-control-request-method": "POST",
        },
      });
      expect(res.headers["access-control-allow-origin"]).toBe(origin);
    }
    await app.close();
  });
});
