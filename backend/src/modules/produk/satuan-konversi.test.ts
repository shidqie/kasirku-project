import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";

/**
 * Integrasi satuan konversi produk:
 * autocomplete, checkout dus -> pouch, validasi stok/satuan, item manual,
 * snapshot riwayat, aturan CRUD satuan, dan backfill data lama.
 */
describe("Satuan konversi produk", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token = "";
  let produkId = "";
  let pelangganId = "";
  let pouchId = "";
  let dusId = "";
  let trxId = "";
  const legacyIds: string[] = [];

  const auth = () => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await buildApp();
    const owner = await prisma.user.findFirst({
      where: { role: "OWNER", aktif: true, status: "ACTIVE" },
    });
    if (!owner) throw new Error("Test butuh user OWNER aktif dari database.");
    token = app.jwt.sign({
      id: owner.id,
      email: owner.email,
      nama: owner.nama,
      role: owner.role,
      permissions: ["*"],
      tokenVersion: owner.tokenVersion,
    });

    const stamp = Date.now();
    const res = await app.inject({
      method: "POST",
      url: "/api/produk",
      headers: auth(),
      payload: {
        sku: `TST-SATUAN-${stamp}`,
        nama: `Produk Satuan Uji ${stamp}`,
        kategori: "Uji",
        satuan: "pouch",
        hargaBeli: 5_000,
        hargaJual: 10_000,
        stok: 30,
        satuanJual: [
          { nama: "pouch", faktorKonversi: 1, hargaJual: 10_000, isDasar: true },
          { nama: "dus", faktorKonversi: 12, hargaJual: 100_000 },
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const produk = res.json().data;
    produkId = produk.id;
    pouchId = produk.satuanJual.find((u: { nama: string }) => u.nama === "pouch").id;
    dusId = produk.satuanJual.find((u: { nama: string }) => u.nama === "dus").id;

    const pelanggan = await prisma.pelanggan.create({
      data: {
        kode: `TST-SATUAN-${stamp}`,
        nama: `Pelanggan Satuan Uji ${stamp}`,
        limitPiutang: 1_000_000,
      },
    });
    pelangganId = pelanggan.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: {
        entitasId: { in: [produkId, pelangganId, ...legacyIds].filter(Boolean) },
      },
    });
    await prisma.transaksiItem.deleteMany({ where: { produkId } });
    await prisma.transaksi.deleteMany({ where: { id: trxId || "__none__" } });
    await prisma.piutang.deleteMany({ where: { pelangganId } });
    await prisma.pelanggan.deleteMany({ where: { id: pelangganId } });
    await prisma.riwayatHarga.deleteMany({ where: { produkId } });
    await prisma.produk.deleteMany({ where: { id: { in: [produkId, ...legacyIds].filter(Boolean) } } });
    await app.close();
    await prisma.$disconnect();
  });

  it("autocomplete mengembalikan satuan, harga, faktor, dan stok satuan dasar", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/produk/cari?q=${encodeURIComponent("Produk Satuan Uji")}`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const row = (res.json().data as Array<Record<string, any>>).find(
      (p) => p.id === produkId
    );
    expect(row).toBeTruthy();
    expect(row.stok).toBe(30);
    expect(row.satuan).toBe("pouch");
    const dus = row.satuanJual.find((u: { nama: string }) => u.nama === "dus");
    expect(dus).toMatchObject({ faktorKonversi: 12, hargaJual: 100_000, isDasar: false });
  });

  it("menolak satuan yang tidak tersedia untuk produk", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/transaksi",
      headers: auth(),
      payload: {
        metodeBayar: "TUNAI",
        bayar: 100_000,
        items: [{ produkId, qty: 1, satuanJualId: "satuan-asing" }],
      },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().message).toMatch(/Satuan tidak tersedia untuk produk/i);
    const produk = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(produk.stok).toBe(30);
  });

  it("dus -> pouch: qtyDasar, harga server, stok berkurang, snapshot tersimpan", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/transaksi",
      headers: auth(),
      payload: {
        metodeBayar: "TUNAI",
        bayar: 200_000,
        items: [{ produkId, qty: 2, satuanJualId: dusId, harga: 1 }],
      },
    });
    expect(res.statusCode).toBe(201);
    const trx = res.json().data;
    trxId = trx.id;
    expect(trx.total).toBe(200_000);
    const item = await prisma.transaksiItem.findFirstOrThrow({
      where: { transaksiId: trxId },
    });
    expect(item).toMatchObject({
      satuanJualId: dusId,
      satuan: "dus",
      faktorKonversi: 12,
      qty: 2,
      qtyDasar: 24,
      harga: 100_000,
    });
    const produk = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(produk.stok).toBe(6);
  });

  it("menolak transaksi saat blokirStokKurang aktif dan qty x faktor melebihi stok", async () => {
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: { blokirStokKurang: true },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/transaksi",
      headers: auth(),
      payload: {
        metodeBayar: "TUNAI",
        bayar: 100_000,
        items: [{ produkId, qty: 1, satuanJualId: dusId }],
      },
    });
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: { blokirStokKurang: false },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().message).toMatch(/Stok .* tidak mencukupi/i);
    const produk = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(produk.stok).toBe(6);
  });

  it("item manual tanpa produkId: satuan bebas, harga manual, stok tetap", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/piutang",
      headers: auth(),
      payload: {
        pelangganId,
        items: [
          {
            namaItem: "Jasa Bungkus",
            qty: 2,
            satuan: "bungkus",
            harga: 2_500,
          },
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const bon = res.json().data;
    expect(bon.total).toBe(5_000);
    expect(bon.items[0]).toMatchObject({
      produkId: null,
      satuan: "bungkus",
      faktorKonversi: 1,
      harga: 2_500,
      qtyDasar: 2,
    });
    const produk = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(produk.stok).toBe(6);
  });

  it("kasbon katalog memakai satuan & harga server serta mengurangi stok qtyDasar", async () => {
    const salah = await app.inject({
      method: "POST",
      url: "/api/piutang",
      headers: auth(),
      payload: {
        pelangganId,
        items: [
          {
            produkId,
            namaItem: "Produk Satuan Uji",
            qty: 1,
            satuan: "bungkus",
            harga: 1,
          },
        ],
      },
    });
    expect(salah.statusCode).toBe(422);
    expect(salah.json().message).toMatch(/Satuan tidak tersedia untuk produk/i);

    const res = await app.inject({
      method: "POST",
      url: "/api/piutang",
      headers: auth(),
      payload: {
        pelangganId,
        items: [
          {
            produkId,
            namaItem: "Produk Satuan Uji",
            qty: 2,
            satuanJualId: pouchId,
            harga: 1,
          },
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const bon = res.json().data;
    expect(bon.items[0]).toMatchObject({
      satuanJualId: pouchId,
      satuan: "pouch",
      faktorKonversi: 1,
      qtyDasar: 2,
      harga: 10_000,
      subtotal: 20_000,
    });
    const produk = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(produk.stok).toBe(4);
  });

  it("riwayat transaksi lama tidak berubah walau konversi diedit", async () => {
    const patch = await app.inject({
      method: "PATCH",
      url: `/api/produk/${produkId}/satuan/${dusId}`,
      headers: auth(),
      payload: { faktorKonversi: 24, hargaJual: 180_000 },
    });
    expect(patch.statusCode).toBe(200);
    expect(patch.json().data.faktorKonversi).toBe(24);

    const item = await prisma.transaksiItem.findFirstOrThrow({
      where: { transaksiId: trxId },
    });
    expect(item.faktorKonversi).toBe(12);
    expect(item.qtyDasar).toBe(24);
    expect(item.harga).toBe(100_000);
  });

  it("satuan terpakai hanya dinonaktifkan; satuan dasar tidak bisa dihapus", async () => {
    const hapusDus = await app.inject({
      method: "DELETE",
      url: `/api/produk/${produkId}/satuan/${dusId}`,
      headers: auth(),
    });
    expect(hapusDus.statusCode).toBe(200);
    expect(hapusDus.json().data).toMatchObject({ aktif: false, dinonaktifkan: true });

    const hapusDasar = await app.inject({
      method: "DELETE",
      url: `/api/produk/${produkId}/satuan/${pouchId}`,
      headers: auth(),
    });
    expect(hapusDasar.statusCode).toBe(422);
    expect(hapusDasar.json().message).toMatch(/Satuan dasar/i);

    const ganda = await app.inject({
      method: "POST",
      url: `/api/produk/${produkId}/satuan`,
      headers: auth(),
      payload: { nama: "pouch", faktorKonversi: 3, hargaJual: 25_000 },
    });
    expect(ganda.statusCode).toBe(409);
  });

  it("migrasi data lama membuat satuan dasar dari kolom produk", async () => {
    const sku = `TST-LEGACY-${Date.now()}`;
    const legacy = await prisma.produk.create({
      data: {
        sku,
        nama: "Produk Lama Uji",
        satuan: "pcs",
        hargaJual: 7_500,
        stok: 4,
      },
    });
    legacyIds.push(legacy.id);

    await prisma.$executeRawUnsafe(`
      INSERT INTO "ProdukSatuan" (
        "id", "produkId", "nama", "faktorKonversi", "hargaJual", "barcode",
        "isDasar", "aktif", "urutan", "createdAt", "updatedAt"
      )
      SELECT
        md5(random()::text || clock_timestamp()::text || p."id"),
        p."id",
        COALESCE(NULLIF(p."satuan", ''), 'pcs'),
        1,
        p."hargaJual",
        p."barcode",
        true,
        true,
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM "Produk" p
      WHERE p."id" = '${legacy.id}'
        AND NOT EXISTS (SELECT 1 FROM "ProdukSatuan" ps WHERE ps."produkId" = p."id");
    `);

    const units = await prisma.produkSatuan.findMany({
      where: { produkId: legacy.id },
    });
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({
      nama: "pcs",
      faktorKonversi: 1,
      hargaJual: 7_500,
      isDasar: true,
    });
  });
});
