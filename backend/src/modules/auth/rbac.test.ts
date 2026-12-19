import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  hasPermission,
  permissionsForRole,
} from "../../shared/permissions.js";

describe("Matriks izin terpusat", () => {
  it("OWNER wildcard, ADMIN & KASIR izin eksplisit", () => {
    expect(ROLE_PERMISSIONS.OWNER).toEqual(["*"]);
    expect(ROLE_PERMISSIONS.ADMIN).not.toContain("*");
    expect(ROLE_PERMISSIONS.KASIR).not.toContain("*");

    expect(hasPermission(ROLE_PERMISSIONS.OWNER, "apa.saja")).toBe(true);
    expect(hasPermission(permissionsForRole("ADMIN"), PERMISSIONS.hargaUpdate)).toBe(true);
    expect(hasPermission(permissionsForRole("KASIR"), PERMISSIONS.hargaRead)).toBe(true);
    expect(hasPermission(permissionsForRole("KASIR"), PERMISSIONS.hargaUpdate)).toBe(false);
    expect(hasPermission(permissionsForRole("KASIR"), PERMISSIONS.penggunaRead)).toBe(false);
    expect(hasPermission(permissionsForRole("KASIR"), PERMISSIONS.qrisVerify)).toBe(false);
  });
});

describe("RBAC endpoint", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function userByRole(role: "OWNER" | "ADMIN" | "KASIR") {
    return prisma.user.findFirst({
      where: { role, aktif: true, status: "ACTIVE" },
    });
  }

  function tokenFor(
    user: NonNullable<Awaited<ReturnType<typeof userByRole>>>,
    tokenVersion = user.tokenVersion
  ) {
    return app.jwt.sign({
      id: user.id,
      email: user.email,
      nama: user.nama,
      role: user.role,
      permissions: user.permissions,
      tokenVersion,
    });
  }

  it("menolak tanpa token dan menolak tokenVersion basi", async () => {
    const unauth = await app.inject({ method: "GET", url: "/api/produk" });
    expect(unauth.statusCode).toBe(401);

    const owner = await userByRole("OWNER");
    if (!owner) return;
    const stale = tokenFor(owner, owner.tokenVersion + 99);
    const res = await app.inject({
      method: "GET",
      url: "/api/produk",
      headers: { authorization: `Bearer ${stale}` },
    });
    expect(res.statusCode).toBe(401);
  });

  it("KASIR boleh baca harga/produk, tetapi ditolak ubah harga/produk dan manajemen pengguna", async () => {
    const kasir = await userByRole("KASIR");
    if (!kasir) return;
    const headers = { authorization: `Bearer ${tokenFor(kasir)}` };

    const bacaHarga = await app.inject({
      method: "GET",
      url: "/api/harga/riwayat",
      headers,
    });
    expect(bacaHarga.statusCode).toBe(200);

    const bacaProduk = await app.inject({ method: "GET", url: "/api/produk", headers });
    expect(bacaProduk.statusCode).toBe(200);

    const ubahHarga = await app.inject({
      method: "PATCH",
      url: "/api/harga/produk-tidak-ada",
      headers,
      payload: { hargaJual: 9_000 },
    });
    expect(ubahHarga.statusCode).toBe(403);

    const ubahProduk = await app.inject({
      method: "PATCH",
      url: "/api/produk/produk-tidak-ada",
      headers,
      payload: { nama: "Coba" },
    });
    expect(ubahProduk.statusCode).toBe(403);

    const pengguna = await app.inject({ method: "GET", url: "/api/users", headers });
    expect(pengguna.statusCode).toBe(403);
  });

  it("ADMIN dapat mengakses matriks peran, tetapi tidak boleh membuat/mengubah OWNER", async () => {
    const admin = await userByRole("ADMIN");
    const kasir = await userByRole("KASIR");
    const owner = await userByRole("OWNER");
    if (!admin) return;
    const headers = { authorization: `Bearer ${tokenFor(admin)}` };

    const matrix = await app.inject({ method: "GET", url: "/api/users/peran", headers });
    expect(matrix.statusCode).toBe(200);
    expect(matrix.json().data.KASIR).not.toContain(PERMISSIONS.hargaUpdate);

    if (kasir) {
      const promote = await app.inject({
        method: "PATCH",
        url: `/api/users/${kasir.id}`,
        headers,
        payload: { role: "OWNER" },
      });
      expect(promote.statusCode).toBe(403);
    }

    if (owner) {
      const editOwner = await app.inject({
        method: "PATCH",
        url: `/api/users/${owner.id}`,
        headers,
        payload: { nama: owner.nama },
      });
      expect(editOwner.statusCode).toBe(403);
    }
  });

  it("OWNER mengakses penuh semua modul inti", async () => {
    const owner = await userByRole("OWNER");
    if (!owner) return;
    const headers = { authorization: `Bearer ${tokenFor(owner)}` };

    for (const url of [
      "/api/produk",
      "/api/users",
      "/api/users/peran",
      "/api/harga/riwayat",
      "/api/audit",
      "/api/piutang",
    ]) {
      const res = await app.inject({ method: "GET", url, headers });
      expect(res.statusCode, url).toBe(200);
    }
  });
});
