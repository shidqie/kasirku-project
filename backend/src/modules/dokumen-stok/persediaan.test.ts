import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";

describe("Persediaan: supplier, dokumen stok, opname", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token = "";
  const stamp = Date.now();
  let produkId = "";
  let dusId = "";
  let supplierId = "";
  let docMasukId = "";
  let docKeluarId = "";
  const createdDocIds: string[] = [];

  const auth = () => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await buildApp();
    const owner = await prisma.user.findFirst({ where: { role: "OWNER", aktif: true, status: "ACTIVE" } });
    if (!owner) throw new Error("Butuh owner");
    token = app.jwt.sign({
      id: owner.id,
      email: owner.email,
      nama: owner.nama,
      role: owner.role,
      permissions: ["*"],
      tokenVersion: owner.tokenVersion,
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/produk",
      headers: auth(),
      payload: {
        sku: `TST-PERS-${stamp}`,
        nama: `Beras Uji Persediaan ${stamp}`,
        kategori: "KategoriUjiPersediaan",
        satuan: "pcs",
        hargaBeli: 1000,
        hargaJual: 2000,
        stok: 10,
        satuanJual: [
          { nama: "pcs", faktorKonversi: 1, hargaJual: 2000, isDasar: true },
          { nama: "dus", faktorKonversi: 3, hargaJual: 5500 },
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const p = res.json().data;
    produkId = p.id;
    dusId = p.satuanJual.find((u: { nama: string }) => u.nama === "dus").id;
  });

  afterAll(async () => {
    await prisma.dokumenStok.deleteMany({ where: { id: { in: createdDocIds } } });
    await prisma.supplier.deleteMany({ where: { nama: `Supplier Uji ${stamp}` } });
    await prisma.produk.deleteMany({ where: { id: produkId } });
    await app.close();
    await prisma.$disconnect();
  });

  it("CRUD supplier + kategori/hari + filter", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/supplier",
      headers: auth(),
      payload: {
        nama: `Supplier Uji ${stamp}`,
        telepon: "081234567890",
        kategori: ["KategoriUjiPersediaan", "KategoriLain"],
        hari: [0, 3],
      },
    });
    expect(created.statusCode).toBe(201);
    const sup = created.json().data;
    supplierId = sup.id;
    expect(sup.kategori).toEqual(expect.arrayContaining(["KategoriUjiPersediaan", "KategoriLain"]));
    expect(sup.hari).toEqual([0, 3]);

    const byHari = await app.inject({
      method: "GET",
      url: "/api/supplier?hari=3&kategori=KategoriUjiPersediaan&search=Supplier%20Uji",
      headers: auth(),
    });
    expect(byHari.statusCode).toBe(200);
    expect(byHari.json().data.some((s: { id: string }) => s.id === supplierId)).toBe(true);

    const patched = await app.inject({
      method: "PATCH",
      url: `/api/supplier/${supplierId}`,
      headers: auth(),
      payload: { hari: [1], kategori: ["KategoriUjiPersediaan"] },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().data.hari).toEqual([1]);
    expect(patched.json().data.kategori).toEqual(["KategoriUjiPersediaan"]);

    const produk = await app.inject({
      method: "GET",
      url: `/api/supplier/${supplierId}/produk`,
      headers: auth(),
    });
    expect(produk.statusCode).toBe(200);
    expect(produk.json().data.some((p: { id: string }) => p.id === produkId)).toBe(true);
  });

  it("barang masuk konversi satuan, idempotensi, dan barang keluar + batal", async () => {
    const key = `test-masuk-${stamp}`;
    const masuk = await app.inject({
      method: "POST",
      url: "/api/dokumen-stok",
      headers: auth(),
      payload: {
        tipe: "MASUK",
        supplierId,
        idempotencyKey: key,
        items: [{ produkId, qty: 2, satuan: "dus", hargaBeli: 900 }],
      },
    });
    expect(masuk.statusCode).toBe(201);
    const doc = masuk.json().data;
    docMasukId = doc.id;
    createdDocIds.push(doc.id);
    expect(doc.items[0].faktorKonversi).toBe(3);
    expect(doc.items[0].qtyDasar).toBe(6);
    let p = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(p.stok).toBe(16);

    const ulang = await app.inject({
      method: "POST",
      url: "/api/dokumen-stok",
      headers: auth(),
      payload: { tipe: "MASUK", idempotencyKey: key, items: [{ produkId, qty: 2, satuan: "dus" }] },
    });
    expect(ulang.statusCode).toBe(200);
    expect(ulang.json().data.id).toBe(docMasukId);
    p = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(p.stok).toBe(16);

    const keluar = await app.inject({
      method: "POST",
      url: "/api/dokumen-stok",
      headers: auth(),
      payload: {
        tipe: "KELUAR",
        alasan: "RUSAK",
        items: [{ produkId, qty: 1, satuanJualId: dusId }],
      },
    });
    expect(keluar.statusCode).toBe(201);
    docKeluarId = keluar.json().data.id;
    createdDocIds.push(docKeluarId);
    p = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(p.stok).toBe(13);

    const terlalu = await app.inject({
      method: "POST",
      url: "/api/dokumen-stok",
      headers: auth(),
      payload: { tipe: "KELUAR", alasan: "HILANG", items: [{ produkId, qty: 99, satuan: "dus" }] },
    });
    expect(terlalu.statusCode).toBe(422);
    p = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(p.stok).toBe(13);

    const batalKeluar = await app.inject({
      method: "POST",
      url: `/api/dokumen-stok/${docKeluarId}/batal`,
      headers: auth(),
    });
    expect(batalKeluar.statusCode).toBe(200);
    p = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(p.stok).toBe(16);

    const hapusSupplier = await app.inject({
      method: "DELETE",
      url: `/api/supplier/${supplierId}`,
      headers: auth(),
    });
    expect(hapusSupplier.statusCode).toBe(409);
    expect(hapusSupplier.json().message).toMatch(/Nonaktifkan/i);
  });

  it("atomik saat satu item gagal (satuan invalid)", async () => {
    const before = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    const res = await app.inject({
      method: "POST",
      url: "/api/dokumen-stok",
      headers: auth(),
      payload: {
        tipe: "MASUK",
        items: [
          { produkId, qty: 1, satuan: "pcs" },
          { produkId, qty: 1, satuan: "tidak-ada" },
        ],
      },
    });
    expect(res.statusCode).toBe(422);
    const after = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(after.stok).toBe(before.stok);
  });

  it("alur stok opname: draft, isi fisik, selesai, kartu stok", async () => {
    const mulai = await app.inject({
      method: "POST",
      url: "/api/dokumen-stok",
      headers: auth(),
      payload: { tipe: "OPNAME", kategori: "KategoriUjiPersediaan" },
    });
    expect(mulai.statusCode).toBe(201);
    const draft = mulai.json().data;
    createdDocIds.push(draft.id);
    expect(draft.status).toBe("DRAFT");
    const item = draft.items.find((i: { produkId: string }) => i.produkId === produkId);
    expect(item.stokSistem).toBe(16);

    const isi = await app.inject({
      method: "PATCH",
      url: `/api/dokumen-stok/${draft.id}`,
      headers: auth(),
      payload: { items: [{ produkId, stokFisik: 20 }] },
    });
    expect(isi.statusCode).toBe(200);

    const selesai = await app.inject({
      method: "POST",
      url: `/api/dokumen-stok/${draft.id}/selesai`,
      headers: auth(),
    });
    expect(selesai.statusCode).toBe(200);
    expect(selesai.json().data.status).toBe("SELESAI");
    const p = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(p.stok).toBe(20);

    const mutasi = await app.inject({
      method: "GET",
      url: `/api/stok/${produkId}/mutasi`,
      headers: auth(),
    });
    expect(mutasi.statusCode).toBe(200);
    expect(mutasi.json().data.mutasi.some((m: { tipe: string; qtyDasar: number }) => m.tipe === "OPNAME" && m.qtyDasar === 4)).toBe(true);

    const list = await app.inject({
      method: "GET",
      url: `/api/stok?search=${encodeURIComponent("Beras Uji Persediaan")}`,
      headers: auth(),
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().data[0].status).toBe("AMAN");
  });
});
