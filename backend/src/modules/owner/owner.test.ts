import { describe, expect, it } from "vitest";
import { StatusPiutang } from "@prisma/client";
import { buildApp } from "../../app.js";
import { env } from "../../config/env.js";
import {
  assertOwnerNotLocked,
  ownerSlugMatches,
  recordOwnerFailure,
  resetOwnerAttemptsForTest,
  ringkasBon,
} from "./owner.service.js";

describe("Owner piutang helpers", () => {
  it("mengunci setelah jumlah percobaan maksimum dan membuka lagi setelah waktunya lewat", () => {
    resetOwnerAttemptsForTest();
    const keys = ["ip:test", "akun:test"];
    const options = { maxAttempts: 2, windowMs: 1_000, lockMs: 1_000 };

    expect(recordOwnerFailure(keys, options, 1_000)).toBe(false);
    expect(recordOwnerFailure(keys, options, 1_100)).toBe(true);

    expect(() => assertOwnerNotLocked(keys, 1_200)).toThrowError(
      /terlalu banyak percobaan/i
    );
    expect(() => assertOwnerNotLocked(keys, 2_200)).not.toThrow();
    resetOwnerAttemptsForTest();
  });

  it("memvalidasi slug rahasia dari konfigurasi", () => {
    expect(ownerSlugMatches(env.OWNER_PIUTANG_SLUG)).toBe(true);
    expect(ownerSlugMatches("slug-yang-salah-dan-cukup-panjang")).toBe(false);
  });

  it("menghitung ulang total dan sisa bon dari subtotal item", () => {
    const hasil = ringkasBon([{ subtotal: 10_000 }, { subtotal: 25_000 }], 5_000);
    expect(hasil.total).toBe(35_000);
    expect(hasil.sisa).toBe(30_000);
    expect(hasil.status).toBe(StatusPiutang.SEBAGIAN);

    const lunas = ringkasBon([{ subtotal: 10_000 }], 15_000);
    expect(lunas.total).toBe(10_000);
    expect(lunas.sisa).toBe(0);
    expect(lunas.status).toBe(StatusPiutang.LUNAS);
  });
});

describe("Owner piutang endpoints", () => {
  it("GET /api/owner/piutang tanpa token menjawab 401", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/owner/piutang",
      remoteAddress: "10.10.0.1",
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("POST /api/owner/login menolak input tidak valid tanpa menyentuh database", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/owner/login",
      payload: { pin: "abc", slug: "x" },
      remoteAddress: "10.10.0.2",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("VALIDATION_ERROR");
    await app.close();
  });

  it("PIN salah 5 kali per IP langsung mengunci dengan 429", async () => {
    const app = await buildApp();
    const remoteAddress = "10.10.0.3";
    const payload = {
      pin: "999999",
      // slug salah agar tidak perlu koneksi database
      slug: "link-owner-palsu-yang-cukup-panjang",
    };

    for (let i = 0; i < 4; i += 1) {
      const res = await app.inject({
        method: "POST",
        url: "/api/owner/login",
        payload,
        remoteAddress,
      });
      expect(res.statusCode).toBe(401);
    }

    const locked = await app.inject({
      method: "POST",
      url: "/api/owner/login",
      payload,
      remoteAddress,
    });
    expect(locked.statusCode).toBe(429);
    expect(locked.json().code).toBe("OWNER_PIN_LOCKED");

    // IP yang sama tetap ditolak walau mencoba slug lain.
    const stillLocked = await app.inject({
      method: "POST",
      url: "/api/owner/login",
      payload: { pin: "123456", slug: env.OWNER_PIUTANG_SLUG },
      remoteAddress,
    });
    expect(stillLocked.statusCode).toBe(429);

    await app.close();
    resetOwnerAttemptsForTest();
  });

  it("token kasir ditolak (403) saat PATCH harga", async () => {
    const app = await buildApp();
    const token = app.jwt.sign({
      id: "kasir-1",
      email: "kasir@kasirku.id",
      nama: "Kasir",
      role: "KASIR",
      permissions: ["pos:create"],
      tokenVersion: 0,
      scope: "owner-piutang",
    });

    const res = await app.inject({
      method: "PATCH",
      url: "/api/owner/piutang/items/item-1",
      headers: { authorization: `Bearer ${token}` },
      payload: { harga: 10_000 },
      remoteAddress: "10.10.0.4",
    });

    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("token owner tanpa scope owner-piutang juga ditolak (403)", async () => {
    const app = await buildApp();
    const token = app.jwt.sign({
      id: "owner-1",
      email: "owner@kasirku.id",
      nama: "Owner",
      role: "OWNER",
      permissions: ["*"],
      tokenVersion: 0,
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/owner/piutang",
      headers: { authorization: `Bearer ${token}` },
      remoteAddress: "10.10.0.5",
    });

    expect(res.statusCode).toBe(403);
    await app.close();
  });
});
