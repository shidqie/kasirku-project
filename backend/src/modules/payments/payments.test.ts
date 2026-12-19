import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";
import { isObjectStorageConfigured, validateImageUpload } from "../../shared/storage.js";

// PNG 1x1 transparan valid
const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("QRIS Statis & Verifikasi Pembayaran", () => {
  const createdTransactionIds: string[] = [];
  let restoredProduk: { id: string; stok: number } | null = null;
  let originalPengaturan: { qrisEnabled: boolean; qrisImageKey: string | null } | null = null;

  afterAll(async () => {
    for (const trxId of createdTransactionIds) {
      await prisma.transaksi.delete({ where: { id: trxId } }).catch(() => {});
    }
    if (restoredProduk) {
      await prisma.produk
        .update({
          where: { id: restoredProduk.id },
          data: { stok: restoredProduk.stok },
        })
        .catch(() => {});
    }
    if (originalPengaturan) {
      await prisma.pengaturanToko
        .update({
          where: { id: "default" },
          data: {
            qrisEnabled: originalPengaturan.qrisEnabled,
            qrisImageKey: originalPengaturan.qrisImageKey,
          },
        })
        .catch(() => {});
    }
    await prisma.$disconnect();
  });

  it("validasi upload gambar menolak format invalid, ukuran berlebih, dan konten palsu", () => {
    expect(() =>
      validateImageUpload("file.pdf", "application/pdf", VALID_PNG_BASE64, 2)
    ).toThrow(/format file tidak valid/i);

    expect(() =>
      validateImageUpload("fake.png", "image/png", Buffer.from("not-an-image").toString("base64"), 2)
    ).toThrow(/bukan gambar yang valid/i);

    const largeBase64 = Buffer.alloc(3 * 1024 * 1024, 0xff).toString("base64");
    expect(() =>
      validateImageUpload("big.jpg", "image/jpeg", largeBase64, 2)
    ).toThrow(/maksimal 2 MB/i);

    const valid = validateImageUpload("proof.png", "image/png", VALID_PNG_BASE64, 2);
    expect(valid.ext).toBe("png");
    expect(valid.mime).toBe("image/png");
  });

  it("menolak akses tanpa autentikasi dan menolak perubahan pengaturan oleh KASIR", async () => {
    const app = await buildApp();

    const unauth = await app.inject({
      method: "GET",
      url: "/api/payments/qris/waiting",
    });
    expect(unauth.statusCode).toBe(401);

    const kasir = await prisma.user.findFirst({
      where: { role: "KASIR", aktif: true, status: "ACTIVE" },
    });
    if (kasir) {
      const token = app.jwt.sign({
        id: kasir.id,
        email: kasir.email,
        nama: kasir.nama,
        role: kasir.role,
        permissions: kasir.permissions,
        tokenVersion: kasir.tokenVersion,
      });

      const forbidden = await app.inject({
        method: "PUT",
        url: "/api/pengaturan/pembayaran",
        headers: { authorization: `Bearer ${token}` },
        payload: { qrisEnabled: true },
      });
      expect(forbidden.statusCode).toBe(403);
    }

    await app.close();
  });

  it("alur penuh QRIS statis: create -> upload bukti -> verify -> stok berkurang 1x -> tolak verify ulang", async () => {
    if (!isObjectStorageConfigured()) {
      return;
    }

    const app = await buildApp();
    const owner = await prisma.user.findFirst({
      where: { role: "OWNER", aktif: true, status: "ACTIVE" },
    });
    const produk = await prisma.produk.findFirst({ where: { aktif: true, stok: { gte: 2 } } });
    if (!owner || !produk) {
      await app.close();
      return;
    }

    restoredProduk = { id: produk.id, stok: produk.stok };
    const cfgBefore = await prisma.pengaturanToko.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });
    originalPengaturan = {
      qrisEnabled: cfgBefore.qrisEnabled,
      qrisImageKey: cfgBefore.qrisImageKey,
    };

    const token = app.jwt.sign({
      id: owner.id,
      email: owner.email,
      nama: owner.nama,
      role: owner.role,
      permissions: owner.permissions,
      tokenVersion: owner.tokenVersion,
    });
    const authHeaders = { authorization: `Bearer ${token}` };

    // Aktifkan QRIS statis untuk pengujian
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: {
        qrisEnabled: true,
        qrisImageKey: cfgBefore.qrisImageKey ?? "settings/qris/test-qris.png",
      },
    });

    // 1. Buat transaksi QRIS (stok belum boleh berkurang)
    const trxRes = await app.inject({
      method: "POST",
      url: "/api/transaksi",
      headers: authHeaders,
      payload: {
        metodeBayar: "QRIS",
        items: [{ produkId: produk.id, qty: 1 }],
      },
    });
    expect(trxRes.statusCode).toBe(201);
    const trxData = trxRes.json().data;
    createdTransactionIds.push(trxData.id);
    expect(trxData.paymentStatus).toBe("PENDING");
    expect(trxData.payment.qrisType).toBe("STATIC");
    expect(trxData.payment.amount).toBe(produk.hargaJual);

    const produkAfterCreate = await prisma.produk.findUnique({ where: { id: produk.id } });
    expect(produkAfterCreate?.stok).toBe(produk.stok);

    // 2. Tolak tanpa alasan wajib -> 400
    const badReject = await app.inject({
      method: "POST",
      url: `/api/payments/qris/${trxData.payment.id}/reject`,
      headers: authHeaders,
      payload: { reason: "" },
    });
    expect(badReject.statusCode).toBe(400);

    // 3. Upload bukti valid -> WAITING_VERIFICATION
    const uploadRes = await app.inject({
      method: "POST",
      url: `/api/payments/qris/${trxData.payment.id}/proof`,
      headers: authHeaders,
      payload: {
        filename: "bukti.png",
        contentType: "image/png",
        base64: VALID_PNG_BASE64,
      },
    });
    expect(uploadRes.statusCode).toBe(200);
    expect(uploadRes.json().data.status).toBe("WAITING_VERIFICATION");

    // 4. Verifikasi kasir -> SUCCESS, PAID, stok berkurang 1x
    const verifyRes = await app.inject({
      method: "POST",
      url: `/api/payments/qris/${trxData.payment.id}/verify`,
      headers: authHeaders,
      payload: {},
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().data.payment.status).toBe("SUCCESS");
    expect(verifyRes.json().data.transaction.paymentStatus).toBe("PAID");

    const produkAfterVerify = await prisma.produk.findUnique({ where: { id: produk.id } });
    expect(produkAfterVerify?.stok).toBe(produk.stok - 1);

    // 5. Verifikasi ulang -> ditolak (409), stok tidak berkurang lagi
    const reverifyRes = await app.inject({
      method: "POST",
      url: `/api/payments/qris/${trxData.payment.id}/verify`,
      headers: authHeaders,
      payload: {},
    });
    expect(reverifyRes.statusCode).toBe(409);

    const produkAfterReverify = await prisma.produk.findUnique({ where: { id: produk.id } });
    expect(produkAfterReverify?.stok).toBe(produk.stok - 1);

    // 6. Tolak payment yang sudah SUCCESS -> ditolak (400)
    const rejectSuccess = await app.inject({
      method: "POST",
      url: `/api/payments/qris/${trxData.payment.id}/reject`,
      headers: authHeaders,
      payload: { reason: "Salah pencet" },
    });
    expect(rejectSuccess.statusCode).toBe(400);

    await app.close();
  });
});
