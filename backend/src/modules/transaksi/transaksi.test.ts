import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { env } from "../../config/env.js";
import { prisma } from "../../shared/db.js";
import { settleQrisResult } from "../payments/payments.service.js";

/**
 * Integrasi QRIS dinamis + riwayat transaksi.
 * Memakai database pengembangan seperti test lain di repo ini.
 */
describe("QRIS Dinamis & Riwayat Transaksi", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token = "";
  let produkId = "";
  const trxIds: string[] = [];
  const orphanIds: string[] = [];
  let originalPengaturan: { qrisEnabled: boolean; qrisImageKey: string | null } | null =
    null;

  const auth = () => ({ authorization: `Bearer ${token}` });
  const stock = async () =>
    (await prisma.produk.findUnique({ where: { id: produkId } }))?.stok ?? 0;

  async function createQris(qty = 1) {
    const res = await app.inject({
      method: "POST",
      url: "/api/transaksi",
      headers: auth(),
      payload: { metodeBayar: "QRIS", items: [{ produkId, qty }] },
    });
    expect(res.statusCode).toBe(201);
    const data = res.json().data;
    trxIds.push(data.id);
    return data as {
      id: string;
      kode: string;
      total: number;
      payment: { id: string; referensiProvider: string; jenis: string };
    };
  }

  beforeAll(async () => {
    app = await buildApp();

    const admin =
      (await prisma.user.findFirst({
        where: { role: "ADMIN", aktif: true, status: "ACTIVE" },
      })) ??
      (await prisma.user.findFirst({ where: { aktif: true, status: "ACTIVE" } }));
    if (!admin) throw new Error("Test butuh user aktif dari database.");
    token = app.jwt.sign({
      id: admin.id,
      email: admin.email,
      nama: admin.nama,
      role: admin.role,
      permissions: [],
      tokenVersion: admin.tokenVersion,
    });

    const produk = await prisma.produk.create({
      data: {
        sku: `TST-QRISD-${Date.now()}`,
        nama: "Produk Uji QRIS Dinamis",
        hargaJual: 25_000,
        stok: 20,
      },
    });
    produkId = produk.id;

    const cfg = await prisma.pengaturanToko.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });
    originalPengaturan = { qrisEnabled: cfg.qrisEnabled, qrisImageKey: cfg.qrisImageKey };
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: {
        qrisEnabled: true,
        qrisImageKey: cfg.qrisImageKey ?? "settings/qris/test-qris.png",
      },
    });
  });

  afterAll(async () => {
    for (const id of trxIds) {
      await prisma.transaksi.delete({ where: { id } }).catch(() => {});
    }
    await prisma.payment.deleteMany({ where: { id: { in: orphanIds } } }).catch(() => {});
    await prisma.produk.delete({ where: { id: produkId } }).catch(() => {});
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
    await app.close();
    await prisma.$disconnect();
  });

  it("checkout QRIS membuat percobaan DINAMIS dengan referensi unik", async () => {
    const trx = await createQris();
    expect(trx.payment.jenis).toBe("DINAMIS");
    expect(trx.payment.referensiProvider).toBeTruthy();
    expect(await stock()).toBe(20);
  });

  it("settlement PAID dengan nominal cocok: lunas + stok berkurang sekali (idempoten)", async () => {
    const trx = await createQris();
    const ref = trx.payment.referensiProvider;

    const first = await settleQrisResult({
      referensiProvider: ref,
      nominal: trx.total,
      status: "PAID",
      nomorReferensi: "RRN-001",
      issuer: "BCA",
    });
    expect(first.unchanged).toBe(false);
    expect(first.transaksi?.paymentStatus).toBe("PAID");
    expect(await stock()).toBe(19);

    // Kirim ulang hasil final yang sama: tidak boleh memotong stok lagi.
    const again = await settleQrisResult({
      referensiProvider: ref,
      nominal: trx.total,
      status: "PAID",
    });
    expect(again.unchanged).toBe(true);
    expect(await stock()).toBe(19);

    // Refund mengembalikan stok.
    const refund = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/refund`,
      headers: auth(),
      payload: { alasan: "Pelanggan membatalkan pembelian" },
    });
    expect(refund.statusCode).toBe(200);
    expect(refund.json().data.paymentStatus).toBe("REFUND");
    expect(await stock()).toBe(20);

    // Refund kedua idempoten (tidak menambah stok lagi).
    const refund2 = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/refund`,
      headers: auth(),
      payload: { alasan: "Pelanggan membatalkan pembelian" },
    });
    expect(refund2.statusCode).toBe(200);
    expect(await stock()).toBe(20);
  });

  it("nominal tidak cocok: pembayaran SUCCESS, transaksi tetap PENDING + perluVerifikasi", async () => {
    const trx = await createQris();
    await settleQrisResult({
      referensiProvider: trx.payment.referensiProvider,
      nominal: trx.total + 5_000,
      status: "PAID",
    });

    const detail = await prisma.transaksi.findUnique({ where: { id: trx.id } });
    expect(detail?.paymentStatus).toBe("PENDING");
    expect(detail?.perluVerifikasi).toBe(true);
    expect(await stock()).toBe(20);
  });

  it("pembayaran yatim dapat ditautkan ke transaksi PENDING", async () => {
    const ref = `ORPHAN-${Date.now()}`;
    const settle = await settleQrisResult({
      referensiProvider: ref,
      nominal: 25_000,
      status: "PAID",
      issuer: "GoPay",
    });
    expect(settle.orphan).toBe(true);
    expect(settle.payment.transactionId).toBeNull();
    orphanIds.push(settle.payment.id);

    const trx = await createQris();
    const link = await app.inject({
      method: "POST",
      url: `/api/payments/${settle.payment.id}/tautkan`,
      headers: auth(),
      payload: { transaksiId: trx.id },
    });
    expect(link.statusCode).toBe(200);
    expect(link.json().data.transaksi.paymentStatus).toBe("PAID");
    expect(await stock()).toBe(19);
  });

  it("batal hanya untuk transaksi menunggu dan idempoten", async () => {
    const trx = await createQris();
    const res = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/batal`,
      headers: auth(),
      payload: { alasan: "Salah input pesanan" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.paymentStatus).toBe("CANCELLED");

    const again = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/batal`,
      headers: auth(),
      payload: { alasan: "Salah input pesanan" },
    });
    expect(again.statusCode).toBe(200);
  });

  it("list mendukung filter status & pagination server-side", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/transaksi?status=BERHASIL&page=1&limit=5",
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.meta.limit).toBe(5);
    expect(body.ringkasan.totalPenjualan).toBeGreaterThanOrEqual(0);
    for (const row of body.data) expect(row.paymentStatus).toBe("PAID");
  });

  it("webhook menolak tanda tangan salah dan menerima tanda tangan valid", async () => {
    const ref = `WH-${Date.now()}`;

    const invalid = await app.inject({
      method: "POST",
      url: "/api/payments/qris/settle",
      headers: { "x-qris-signature": "deadbeef" },
      payload: { referensiProvider: ref, nominal: 10_000, status: "PAID" },
    });
    expect(invalid.statusCode).toBe(401);

    const signature = createHmac("sha256", env.QRIS_HMAC_SECRET)
      .update(`${ref}:10000:PAID`)
      .digest("hex");

    const valid = await app.inject({
      method: "POST",
      url: "/api/payments/qris/settle",
      headers: { "x-qris-signature": signature },
      payload: { referensiProvider: ref, nominal: 10_000, status: "PAID" },
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().orphan).toBe(true);
    orphanIds.push(valid.json().data.id);
  });

  it("batal/refund menolak kasir tanpa izin transaksi.cancel", async () => {
    const kasir = await prisma.user.findFirst({
      where: { role: "KASIR", aktif: true, status: "ACTIVE" },
    });
    if (!kasir) return;
    const kasirToken = app.jwt.sign({
      id: kasir.id,
      email: kasir.email,
      nama: kasir.nama,
      role: "KASIR",
      permissions: kasir.permissions.filter((p) => p !== "transaksi:refund"),
      tokenVersion: kasir.tokenVersion,
    });
    const trx = await createQris();
    const res = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/batal`,
      headers: { authorization: `Bearer ${kasirToken}` },
      payload: { alasan: "Coba batalkan" },
    });
    expect(res.statusCode).toBe(403);
    // pastikan masih pending (tidak berubah)
    const detail = await prisma.transaksi.findUnique({ where: { id: trx.id } });
    expect(detail?.paymentStatus).toBe("PENDING");
  });

  it("buat QR ulang mengedaluwarsakan QR lama dan hanya menyisakan satu PENDING", async () => {
    const trx = await createQris();
    const res = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/qris/ulang`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(201);

    const payments = await prisma.payment.findMany({
      where: { transactionId: trx.id },
      orderBy: { createdAt: "asc" },
    });
    expect(payments).toHaveLength(2);
    expect(payments.filter((p) => p.status === "PENDING")).toHaveLength(1);
    expect(payments[0].status).toBe("EXPIRED");
    expect(payments[1].referensiProvider).not.toBe(trx.payment.referensiProvider);
  });

  it("batal ditolak untuk transaksi yang sudah PAID", async () => {
    const trx = await createQris();
    await settleQrisResult({
      referensiProvider: trx.payment.referensiProvider,
      nominal: trx.total,
      status: "PAID",
    });

    const res = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/batal`,
      headers: auth(),
      payload: { alasan: "Coba batalkan transaksi lunas" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code ?? res.json().error?.code).toBe("USE_REFUND");
  });

  it("refund ditolak untuk transaksi yang belum dibayar", async () => {
    const trx = await createQris();
    const res = await app.inject({
      method: "POST",
      url: `/api/transaksi/${trx.id}/refund`,
      headers: auth(),
      payload: { alasan: "Refund transaksi pending" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code ?? res.json().error?.code).toBe("INVALID_STATUS");
  });

  it("list mencari referensi QRIS dan memfilter metode serta perluVerifikasi", async () => {
    const trx = await createQris();
    const ref = trx.payment.referensiProvider;

    const byRef = await app.inject({
      method: "GET",
      url: `/api/transaksi?q=${encodeURIComponent(ref)}`,
      headers: auth(),
    });
    expect(byRef.statusCode).toBe(200);
    expect(byRef.json().data.some((t: { id: string }) => t.id === trx.id)).toBe(true);

    const byMetode = await app.inject({
      method: "GET",
      url: "/api/transaksi?metode=QRIS&limit=100",
      headers: auth(),
    });
    expect(byMetode.statusCode).toBe(200);
    for (const row of byMetode.json().data) expect(row.metodeBayar).toBe("QRIS");

    // Buat satu transaksi dengan nominal tidak cocok → perluVerifikasi.
    const mismatch = await createQris();
    await settleQrisResult({
      referensiProvider: mismatch.payment.referensiProvider,
      nominal: mismatch.total + 1_000,
      status: "PAID",
    });
    const verifikasi = await app.inject({
      method: "GET",
      url: "/api/transaksi?perluVerifikasi=true&limit=100",
      headers: auth(),
    });
    expect(verifikasi.statusCode).toBe(200);
    expect(verifikasi.json().data.some((t: { id: string }) => t.id === mismatch.id)).toBe(true);
    for (const row of verifikasi.json().data) expect(row.perluVerifikasi).toBe(true);
  });
});
