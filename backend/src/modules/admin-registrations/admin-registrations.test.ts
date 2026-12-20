import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";

const stamp = Date.now();
const adminEmail = `admin-uji-${stamp}@example.com`;
const kasirEmail = `kasir-uji-${stamp}@example.com`;
const pendaftarEmail = `pendaftar-uji-${stamp}@example.com`;
const pendaftarDitolakEmail = `ditolak-uji-${stamp}@example.com`;
const PASSWORD = "rahasia123";

let app: FastifyInstance;
let adminId = "";
let kasirId = "";
let adminToken = "";
let kasirToken = "";

function sign(user: {
  id: string;
  email: string;
  nama: string;
  role: "ADMIN" | "KASIR" | "OWNER";
  permissions: string[];
  tokenVersion: number;
}) {
  return app.jwt.sign(user);
}

beforeAll(async () => {
  app = await buildApp();
  const hash = await bcrypt.hash(PASSWORD, 10);

  const admin = await prisma.user.create({
    data: {
      nama: "Admin Uji",
      email: adminEmail,
      passwordHash: hash,
      role: "ADMIN",
      status: "ACTIVE",
      aktif: true,
      permissions: ["*"],
    },
  });
  adminId = admin.id;
  adminToken = sign({
    id: admin.id,
    email: admin.email,
    nama: admin.nama,
    role: "ADMIN",
    permissions: admin.permissions,
    tokenVersion: admin.tokenVersion,
  });

  const kasir = await prisma.user.create({
    data: {
      nama: "Kasir Uji",
      email: kasirEmail,
      passwordHash: hash,
      role: "KASIR",
      status: "ACTIVE",
      aktif: true,
      permissions: ["pos:create"],
    },
  });
  kasirId = kasir.id;
  kasirToken = sign({
    id: kasir.id,
    email: kasir.email,
    nama: kasir.nama,
    role: "KASIR",
    permissions: kasir.permissions,
    tokenVersion: kasir.tokenVersion,
  });
});

afterAll(async () => {
  const users = await prisma.user.findMany({
    where: {
      email: { in: [adminEmail, kasirEmail, pendaftarEmail, pendaftarDitolakEmail] },
    },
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
    await prisma.passwordResetToken.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }

  await app.close();
});

describe("Guard endpoint verifikasi & notifikasi", () => {
  it("menolak akses tanpa token (401)", async () => {
    for (const [method, url] of [
      ["GET", "/api/notifications"],
      ["GET", "/api/admin/registrations"],
      ["POST", "/api/notifications/read-all"],
    ] as const) {
      const res = await app.inject({ method, url });
      expect(res.statusCode).toBe(401);
    }
  });

  it("menolak kasir ke endpoint admin (403)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/registrations",
      headers: { authorization: `Bearer ${kasirToken}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it("menolak role admin dari registrasi publik dan password < 8", async () => {
    const adminRole = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        nama: "Penyusup",
        email: `admin-palsu-${stamp}@example.com`,
        password: PASSWORD,
        role: "admin",
      },
    });
    expect(adminRole.statusCode).toBe(400);

    const shortPassword = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        nama: "Password Pendek",
        email: `pendek-${stamp}@example.com`,
        password: "1234567",
        role: "kasir",
      },
    });
    expect(shortPassword.statusCode).toBe(400);
  });

  it("menolak alasan penolakan kurang dari 5 karakter (400)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/registrations/id-tidak-ada/reject",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "no" },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("Alur registrasi -> verifikasi admin", () => {
  it("registrasi pending, notifikasi admin, approve, login, tolak, daftar ulang", async () => {
    // 1. Daftar sebagai kasir.
    const daftar = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        nama: "Pendaftar Uji",
        email: pendaftarEmail,
        password: PASSWORD,
        role: "kasir",
      },
    });
    expect(daftar.statusCode).toBe(201);
    expect(daftar.json().data.user.status).toBe("PENDING");
    expect(daftar.json().data.token).toBeUndefined();

    const pendaftar = await prisma.user.findUniqueOrThrow({
      where: { email: pendaftarEmail },
    });
    expect(pendaftar.status).toBe("PENDING");

    // 2. Notifikasi untuk admin aktif.
    const notif = await app.inject({
      method: "GET",
      url: "/api/notifications",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(notif.statusCode).toBe(200);
    const notifTerkait = (
      notif.json().data as Array<{ id: string; relatedUserId: string }>
    ).find((n) => n.relatedUserId === pendaftar.id);
    expect(notifTerkait).toBeTruthy();

    // 3. Login sebelum email terverifikasi ditolak.
    const loginBelumVerifikasi = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: pendaftarEmail, password: PASSWORD },
    });
    expect(loginBelumVerifikasi.statusCode).toBe(403);
    expect(loginBelumVerifikasi.json().code).toBe("EMAIL_NOT_VERIFIED");

    // Tandai email terverifikasi (kode mentah disimpan hashed di DB).
    await prisma.user.update({
      where: { id: pendaftar.id },
      data: { emailVerifiedAt: new Date() },
    });

    // Login sebelum disetujui admin -> PENDING.
    const loginPending = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: pendaftarEmail, password: PASSWORD },
    });
    expect(loginPending.statusCode).toBe(403);
    expect(loginPending.json().code).toBe("PENDING");

    // 4. Setujui lewat admin.
    const approve = await app.inject({
      method: "POST",
      url: `/api/admin/registrations/${pendaftar.id}/approve`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(approve.statusCode).toBe(200);
    expect(approve.json().data.status).toBe("ACTIVE");

    // Notifikasi terkait jadi terbaca.
    const notifSetelah = await app.inject({
      method: "GET",
      url: "/api/notifications",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const notifTerbaca = (
      notifSetelah.json().data as Array<{
        id: string;
        relatedUserId: string;
        isRead: boolean;
      }>
    ).find((n) => n.relatedUserId === pendaftar.id);
    expect(notifTerbaca?.isRead).toBe(true);

    // 5. Login sekarang berhasil.
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: pendaftarEmail, password: PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().data.token).toBeTruthy();

    // 6. Daftar lagi lalu tolak dengan alasan.
    const daftarDitolak = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        nama: "Pendaftar Ditolak",
        email: pendaftarDitolakEmail,
        password: PASSWORD,
        role: "owner",
      },
    });
    expect(daftarDitolak.statusCode).toBe(201);
    const ditolak = await prisma.user.findUniqueOrThrow({
      where: { email: pendaftarDitolakEmail },
    });

    const reject = await app.inject({
      method: "POST",
      url: `/api/admin/registrations/${ditolak.id}/reject`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "Data tidak sesuai dengan pemilik toko." },
    });
    expect(reject.statusCode).toBe(200);
    expect(reject.json().data.status).toBe("REJECTED");

    const loginRejected = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: pendaftarDitolakEmail, password: PASSWORD },
    });
    expect(loginRejected.statusCode).toBe(403);
    expect(loginRejected.json().code).toBe("REJECTED");
    expect(loginRejected.json().reason).toBe(
      "Data tidak sesuai dengan pemilik toko."
    );

    // 7. Daftar ulang setelah ditolak dikembalikan ke PENDING.
    const daftarUlang = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        nama: "Pendaftar Ditolak",
        email: pendaftarDitolakEmail,
        password: "rahasia456",
        role: "owner",
      },
    });
    expect(daftarUlang.statusCode).toBe(201);
    expect(daftarUlang.json().data.user.status).toBe("PENDING");
    expect(
      await prisma.user.findUniqueOrThrow({
        where: { email: pendaftarDitolakEmail },
        select: { rejectionReason: true },
      })
    ).toEqual({ rejectionReason: null });

    // 8. Email aktif/pending tidak boleh didaftarkan ulang.
    const duplikat = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        nama: "Duplikat",
        email: pendaftarEmail,
        password: PASSWORD,
        role: "kasir",
      },
    });
    expect(duplikat.statusCode).toBe(409);
  });
});
