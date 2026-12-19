import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";
import { isObjectStorageConfigured } from "../../shared/storage.js";

// PNG 1x1 transparan valid
const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("Bukti pembayaran piutang", () => {
  const createdPelangganIds: string[] = [];
  const createdPiutangIds: string[] = [];
  const createdPembayaranIds: string[] = [];

  afterAll(async () => {
    await prisma.auditLog
      .deleteMany({
        where: {
          entitasId: {
            in: [...createdPiutangIds, ...createdPembayaranIds],
          },
        },
      })
      .catch(() => {});
    await prisma.mutasiKas
      .deleteMany({ where: { referensiId: { in: createdPembayaranIds } } })
      .catch(() => {});
    await prisma.pembayaranPiutang
      .deleteMany({ where: { id: { in: createdPembayaranIds } } })
      .catch(() => {});
    await prisma.piutang
      .deleteMany({ where: { id: { in: createdPiutangIds } } })
      .catch(() => {});
    await prisma.pelanggan
      .deleteMany({ where: { id: { in: createdPelangganIds } } })
      .catch(() => {});
    await prisma.$disconnect();
  });

  it("menyimpan bukti ke storage lewat pembayaran dan dapat diunggah ulang", async () => {
    if (!isObjectStorageConfigured()) return;

    const app = await buildApp();
    const owner = await prisma.user.findFirst({
      where: { role: "OWNER", aktif: true, status: "ACTIVE" },
    });
    if (!owner) {
      await app.close();
      return;
    }
    const token = app.jwt.sign({
      id: owner.id,
      email: owner.email,
      nama: owner.nama,
      role: owner.role,
      permissions: owner.permissions,
      tokenVersion: owner.tokenVersion,
    });
    const headers = { authorization: `Bearer ${token}` };

    const pelanggan = await prisma.pelanggan.create({
      data: {
        kode: `TST-BUKTI-${Date.now()}`,
        nama: "Pelanggan Uji Bukti",
        limitPiutang: 500_000,
      },
    });
    createdPelangganIds.push(pelanggan.id);

    // 1. Buat kasbon.
    const kasbon = await app.inject({
      method: "POST",
      url: "/api/piutang",
      headers,
      payload: {
        pelangganId: pelanggan.id,
        items: [{ namaItem: "Barang Uji", qty: 1, harga: 20_000 }],
      },
    });
    expect(kasbon.statusCode).toBe(201);
    const bon = kasbon.json().data;
    createdPiutangIds.push(bon.id);

    // 2. Bayar dengan bukti base64 -> tersimpan ke storage, bukan data URL.
    const bayar = await app.inject({
      method: "POST",
      url: `/api/piutang/${pelanggan.id}/bayar`,
      headers,
      payload: {
        mode: "PER_NOTA",
        piutangId: bon.id,
        jumlah: 10_000,
        metode: "QRIS",
        bukti: {
          filename: "bukti.png",
          contentType: "image/png",
          base64: VALID_PNG_BASE64,
        },
      },
    });
    expect(bayar.statusCode).toBe(200);

    const pembayaran = await prisma.pembayaranPiutang.findFirst({
      where: { piutangId: bon.id },
    });
    expect(pembayaran).toBeTruthy();
    if (!pembayaran) return;
    createdPembayaranIds.push(pembayaran.id);
    expect(pembayaran.buktiUrl).toMatch(new RegExp(`^piutang/${pelanggan.id}/`));

    // 3. Detail mengembalikan id pembayaran + URL bukti bertanda tangan.
    const detail = await app.inject({
      method: "GET",
      url: `/api/piutang/${pelanggan.id}`,
      headers,
    });
    expect(detail.statusCode).toBe(200);
    const row = (detail.json().data.pembayaranPiutang as Array<Record<string, unknown>>).find(
      (p) => p.id === pembayaran.id
    );
    expect(row).toBeTruthy();
    expect(String(row?.buktiUrl)).toMatch(/^https?:\/\//);

    // 4. Unggah ulang bukti lewat endpoint baris riwayat.
    const ganti = await app.inject({
      method: "POST",
      url: `/api/piutang/pembayaran/${pembayaran.id}/bukti`,
      headers,
      payload: {
        filename: "bukti-baru.png",
        contentType: "image/png",
        base64: VALID_PNG_BASE64,
      },
    });
    expect(ganti.statusCode).toBe(200);
    expect(ganti.json().data.id).toBe(pembayaran.id);

    const audit = await prisma.auditLog.findFirst({
      where: { entitasId: pembayaran.id, aksi: "BUKTI_PEMBAYARAN_PIUTANG_DIGANTI" },
    });
    expect(audit).toBeTruthy();

    await app.close();
  });
});
