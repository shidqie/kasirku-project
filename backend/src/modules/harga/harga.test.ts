import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";

/**
 * Riwayat perubahan harga: pencatatan dari semua jalur ubah harga
 * (`/api/harga/:produkId` dan `PATCH /api/produk/:id`) serta endpoint
 * dashboard `GET /api/dashboard/price-changes`.
 */
describe("Riwayat Perubahan Harga", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token = "";
  let produkId = "";
  let riwayatAwal = 0;

  const auth = () => ({ authorization: `Bearer ${token}` });
  const namaProduk = `Produk Uji Riwayat Harga ${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();

    const user = await prisma.user.findFirst({
      where: { role: "OWNER", aktif: true, status: "ACTIVE" },
    });
    if (!user) throw new Error("Test butuh user OWNER aktif dari database.");
    token = app.jwt.sign({
      id: user.id,
      email: user.email,
      nama: user.nama,
      role: user.role,
      permissions: ["*"],
      tokenVersion: user.tokenVersion,
    });

    const produk = await prisma.produk.create({
      data: {
        sku: `TST-HRG-${Date.now()}`,
        nama: namaProduk,
        hargaJual: 10_000,
        hargaBeli: 7_000,
        stok: 5,
      },
    });
    produkId = produk.id;
    riwayatAwal = await prisma.riwayatHarga.count({ where: { namaProduk } });
  });

  afterAll(async () => {
    await prisma.riwayatHarga.deleteMany({ where: { namaProduk } }).catch(() => {});
    await prisma.produk.delete({ where: { id: produkId } }).catch(() => {});
    await app.close();
    await prisma.$disconnect();
  });

  it("mencatat riwayat saat harga berubah lewat /api/harga/:produkId", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/harga/${produkId}`,
      headers: auth(),
      payload: { hargaJual: 12_000, hargaBeli: 8_000 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.hargaJual).toBe(12_000);

    const rows = await prisma.riwayatHarga.findMany({ where: { produkId } });
    expect(rows).toHaveLength(riwayatAwal + 1);
    const row = rows[rows.length - 1];
    expect(row.namaProduk).toBe(namaProduk);
    expect(row.hargaJualLama).toBe(10_000);
    expect(row.hargaJualBaru).toBe(12_000);
    expect(row.hargaBeliLama).toBe(7_000);
    expect(row.hargaBeliBaru).toBe(8_000);

    const audit = await prisma.auditLog.findFirst({
      where: { entitas: "Produk", entitasId: produkId, aksi: "HARGA_DIUBAH" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
  });

  it("tidak mencatat riwayat bila harga tidak berubah", async () => {
    const before = await prisma.riwayatHarga.count({ where: { produkId } });

    const res = await app.inject({
      method: "PATCH",
      url: `/api/harga/${produkId}`,
      headers: auth(),
      payload: { hargaJual: 12_000, hargaBeli: 8_000 },
    });
    expect(res.statusCode).toBe(200);

    // Ubah data non-harga lewat edit produk juga tidak boleh mencatat riwayat.
    const edit = await app.inject({
      method: "PATCH",
      url: `/api/produk/${produkId}`,
      headers: auth(),
      payload: { satuan: "box" },
    });
    expect(edit.statusCode).toBe(200);

    const after = await prisma.riwayatHarga.count({ where: { produkId } });
    expect(after).toBe(before);
  });

  it("edit produk yang mengubah harga juga mencatat riwayat", async () => {
    const before = await prisma.riwayatHarga.count({ where: { produkId } });

    const res = await app.inject({
      method: "PATCH",
      url: `/api/produk/${produkId}`,
      headers: auth(),
      payload: { hargaJual: 15_000 },
    });
    expect(res.statusCode).toBe(200);

    const rows = await prisma.riwayatHarga.findMany({
      where: { produkId },
      orderBy: { createdAt: "desc" },
    });
    expect(rows).toHaveLength(before + 1);
    expect(rows[0].hargaJualLama).toBe(12_000);
    expect(rows[0].hargaJualBaru).toBe(15_000);
  });

  it("GET /api/dashboard/price-changes mengembalikan perubahan terbaru", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/dashboard/price-changes?limit=5",
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);

    const body = res.json();
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);

    const entry = body.data.find(
      (row: { nama: string; hargaBaru: number; hargaLama: number }) =>
        row.nama === namaProduk && row.hargaBaru === 15_000
    );
    expect(entry).toBeTruthy();
    expect(entry.hargaLama).toBe(12_000);
  });

  it("menolak price-changes tanpa autentikasi", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/dashboard/price-changes",
    });
    expect(res.statusCode).toBe(401);
  });
});
