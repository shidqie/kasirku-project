import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../app.js";
import { env } from "../../config/env.js";
import { prisma } from "../../shared/db.js";

// Tes ini menyentuh database. Jalankan hanya terhadap database uji/disposable.
const PASSWORD = "rahasia123";
const stamp = Date.now();
const createdEmails: string[] = [];

interface SentEmail {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

let app: FastifyInstance;
let sent: SentEmail[] = [];
let failEmail = false;
const originalFetch = globalThis.fetch;
const originalKey = env.RESEND_API_KEY;

beforeAll(async () => {
  env.RESEND_API_KEY = "re_test_key";
  globalThis.fetch = vi.fn(async (_url, init) => {
    if (failEmail) {
      return { ok: false, status: 503 } as Response;
    }
    sent.push(JSON.parse(String(init?.body)) as SentEmail);
    return { ok: true, status: 200 } as Response;
  }) as unknown as typeof fetch;
  app = await buildApp();
});

beforeEach(() => {
  failEmail = false;
});

afterAll(async () => {
  globalThis.fetch = originalFetch;
  env.RESEND_API_KEY = originalKey;

  if (createdEmails.length > 0) {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.notification.deleteMany({
        where: { OR: [{ userId: { in: ids } }, { relatedUserId: { in: ids } }] },
      });
      await prisma.auditLog.deleteMany({
        where: { OR: [{ userId: { in: ids } }, { entitasId: { in: ids } }] },
      });
      await prisma.passwordResetToken.deleteMany({ where: { userId: { in: ids } } });
      await prisma.emailVerificationToken.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  }

  await app.close();
});

function newEmail(label: string) {
  const email = `${label}-${stamp}@example.com`;
  createdEmails.push(email);
  return email;
}

function lastEmailTo(email: string, subjectPart?: string): SentEmail | undefined {
  return [...sent]
    .reverse()
    .find(
      (e) =>
        e.to.includes(email) &&
        (!subjectPart || e.subject.toLowerCase().includes(subjectPart.toLowerCase()))
    );
}

function codeFromEmail(email: SentEmail): string {
  const line = email.text.split("\n").find((l) => /^\d{6}$/.test(l.trim()));
  if (!line) throw new Error("Kode verifikasi tidak ditemukan di email");
  return line.trim();
}

function tokenFromResetEmail(email: SentEmail): string {
  const match = email.text.match(/reset-password\?token=([a-f0-9]{64})/);
  if (!match) throw new Error("Token reset tidak ditemukan di email");
  return match[1];
}

async function register(email: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      nama: "Pendaftar Uji",
      email,
      password: PASSWORD,
      role: "kasir",
    },
  });
}

describe("Verifikasi email pendaftaran", () => {
  it("mengirim kode, membatasi percobaan, dan kode baru menggantikan kode lama", async () => {
    const email = newEmail("verif");
    const daftar = await register(email);
    expect(daftar.statusCode).toBe(201);
    expect(daftar.json().data.emailSent).toBe(true);

    const emailPertama = lastEmailTo(email, "verifikasi");
    expect(emailPertama).toBeTruthy();
    const kodePertama = codeFromEmail(emailPertama!);
    expect(kodePertama).toMatch(/^\d{6}$/);

    const duplikat = await register(email);
    expect(duplikat.statusCode).toBe(409);

    // Kode salah dihitung; lima percobaan salah mengunci kode.
    const salah = kodePertama === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/verify-email",
        payload: { email, code: salah },
      });
      expect(res.statusCode).toBe(400);
    }

    const kunci = await app.inject({
      method: "POST",
      url: "/api/auth/verify-email",
      payload: { email, code: kodePertama },
    });
    expect(kunci.statusCode).toBe(400);

    // Resend sebelum 60 detik ditolak.
    const terlaluCepat = await app.inject({
      method: "POST",
      url: "/api/auth/resend-verification",
      payload: { email },
    });
    expect(terlaluCepat.statusCode).toBe(429);
    expect(terlaluCepat.json().code).toBe("RESEND_TOO_SOON");

    // Majukan waktu kirim agar resend diizinkan.
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    await prisma.emailVerificationToken.update({
      where: { userId: user.id },
      data: { lastSentAt: new Date(Date.now() - 61_000) },
    });

    const sentBeforeResend = sent.length;
    const resend = await app.inject({
      method: "POST",
      url: "/api/auth/resend-verification",
      payload: { email },
    });
    expect(resend.statusCode).toBe(200);

    const emailKedua = sent.slice(sentBeforeResend).find((e) => e.to.includes(email));
    expect(emailKedua).toBeTruthy();
    const kodeKedua = codeFromEmail(emailKedua!);
    expect(kodeKedua).toMatch(/^\d{6}$/);

    // Kode lama sudah tidak berlaku.
    const kodeLama = await app.inject({
      method: "POST",
      url: "/api/auth/verify-email",
      payload: { email, code: kodePertama },
    });
    expect(kodeLama.statusCode).toBe(400);

    const benar = await app.inject({
      method: "POST",
      url: "/api/auth/verify-email",
      payload: { email, code: kodeKedua },
    });
    expect(benar.statusCode).toBe(200);
    expect(benar.json().data.verified).toBe(true);

    // Kode sekali pakai: verifikasi ulang tidak membuka akses baru.
    const ulang = await app.inject({
      method: "POST",
      url: "/api/auth/verify-email",
      payload: { email, code: kodeKedua },
    });
    expect(ulang.statusCode).toBe(200);
    expect(ulang.json().data.alreadyVerified).toBe(true);

    const tersimpan = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(tersimpan.emailVerifiedAt).toBeTruthy();
    expect(tersimpan.status).toBe("PENDING");
  });

  it("kegagalan Resend tidak membuat akun ganda dan bisa kirim ulang segera", async () => {
    const email = newEmail("gagal");
    failEmail = true;
    const daftar = await register(email);
    expect(daftar.statusCode).toBe(201);
    expect(daftar.json().data.emailSent).toBe(false);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(await prisma.emailVerificationToken.count({ where: { userId: user.id } })).toBe(0);

    failEmail = false;
    const resend = await app.inject({
      method: "POST",
      url: "/api/auth/resend-verification",
      payload: { email },
    });
    expect(resend.statusCode).toBe(200);
    expect(lastEmailTo(email, "verifikasi")).toBeTruthy();

    const daftarLagi = await register(email);
    expect(daftarLagi.statusCode).toBe(409);
  });
});

describe("Login dengan verifikasi email dan reset password", () => {
  it("menolak akun aktif yang emailnya belum diverifikasi, legacy tetap bisa masuk", async () => {
    const unverifiedEmail = newEmail("belum-verif");
    const legacyEmail = newEmail("legacy");
    const hash = await bcrypt.hash(PASSWORD, 10);

    await prisma.user.create({
      data: {
        nama: "Belum Verifikasi",
        email: unverifiedEmail,
        passwordHash: hash,
        role: "KASIR",
        status: "ACTIVE",
        aktif: true,
        permissions: ["*"],
      },
    });

    await prisma.user.create({
      data: {
        nama: "Akun Lama",
        email: legacyEmail,
        passwordHash: hash,
        role: "KASIR",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        aktif: true,
        permissions: ["*"],
      },
    });

    const ditolak = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: unverifiedEmail, password: PASSWORD },
    });
    expect(ditolak.statusCode).toBe(403);
    expect(ditolak.json().code).toBe("EMAIL_NOT_VERIFIED");

    const legacy = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: legacyEmail, password: PASSWORD },
    });
    expect(legacy.statusCode).toBe(200);
    expect(legacy.json().data.token).toBeTruthy();
  });

  it("menolak tautan reset kedaluwarsa dan bekas, lalu mengirim notifikasi perubahan", async () => {
    const email = newEmail("reset");
    const hash = await bcrypt.hash(PASSWORD, 10);
    const user = await prisma.user.create({
      data: {
        nama: "Reset Uji",
        email,
        passwordHash: hash,
        role: "KASIR",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        aktif: true,
        permissions: ["*"],
      },
    });

    // Permintaan pertama lalu kedaluwarsakan token di DB.
    const minta1 = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      payload: { email },
    });
    expect(minta1.statusCode).toBe(200);
    const token1 = tokenFromResetEmail(lastEmailTo(email, "atur ulang")!);
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const pakaiKedaluwarsa = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: token1, password: "passwordBaru123" },
    });
    expect(pakaiKedaluwarsa.statusCode).toBe(400);
    expect(pakaiKedaluwarsa.json().code).toBe("INVALID_RESET_TOKEN");

    // Permintaan kedua menghasilkan token baru yang sah.
    const minta2 = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      payload: { email },
    });
    expect(minta2.statusCode).toBe(200);
    const token2 = tokenFromResetEmail(lastEmailTo(email, "atur ulang")!);

    const berhasil = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: token2, password: "passwordBaru123" },
    });
    expect(berhasil.statusCode).toBe(200);

    // Token bekas tidak bisa dipakai lagi.
    const pakaiUlang = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: token2, password: "passwordLain123" },
    });
    expect(pakaiUlang.statusCode).toBe(400);

    // Sesi lama dicabut dan email pemberitahuan dikirim.
    const updated = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(updated.tokenVersion).toBe(user.tokenVersion + 1);
    expect(lastEmailTo(email, "telah diubah")).toBeTruthy();

    const masukBaru = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password: "passwordBaru123" },
    });
    expect(masukBaru.statusCode).toBe(200);
  });

  it("tidak mengirim email reset untuk akun yang belum disetujui admin", async () => {
    const email = newEmail("pending-reset");
    const hash = await bcrypt.hash(PASSWORD, 10);
    await prisma.user.create({
      data: {
        nama: "Pending Reset",
        email,
        passwordHash: hash,
        role: "KASIR",
        status: "PENDING",
        emailVerifiedAt: new Date(),
        aktif: true,
        permissions: ["*"],
      },
    });

    const before = sent.length;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      payload: { email },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().message).toMatch(/jika email terdaftar/i);
    expect(sent.length).toBe(before);
  });
});
