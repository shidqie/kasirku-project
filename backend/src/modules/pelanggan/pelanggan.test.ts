import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";

/**
 * Verifikasi statistik pelanggan:
 * - kasbon manual (hanya Piutang, tanpa Transaksi) ikut menambah kunjungan & belanja;
 * - kasbon POS (Transaksi KASBON + Piutang) dihitung sekali sebagai piutang;
 * - transaksi langsung (non-KASBON) dihitung terpisah.
 */
describe("Statistik kunjungan pelanggan", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token = "";
  let user: { id: string; email: string; nama: string; role: "OWNER" } | null = null;
  let pelangganId = "";
  const namaPelanggan = `Pelanggan Uji Statistik ${Date.now()}`;

  const auth = () => ({ authorization: `Bearer ${token}` });

  async function ambilStatistik() {
    const res = await app.inject({
      method: "GET",
      url: `/api/pelanggan?search=${encodeURIComponent(namaPelanggan)}`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    const row = (res.json().data as Array<Record<string, unknown>>).find(
      (p) => p.id === pelangganId
    );
    expect(row).toBeTruthy();
    return row as Record<string, unknown>;
  }

  beforeAll(async () => {
    app = await buildApp();
    const owner = await prisma.user.findFirst({
      where: { role: "OWNER", aktif: true, status: "ACTIVE" },
    });
    if (!owner) throw new Error("Test butuh user OWNER aktif dari database.");
    user = owner;
    token = app.jwt.sign({
      id: owner.id,
      email: owner.email,
      nama: owner.nama,
      role: owner.role,
      permissions: ["*"],
      tokenVersion: owner.tokenVersion,
    });

    const pelanggan = await prisma.pelanggan.create({
      data: {
        kode: `TST-STAT-${Date.now()}`,
        nama: namaPelanggan,
        limitPiutang: 5_000_000,
      },
    });
    pelangganId = pelanggan.id;
  });

  afterAll(async () => {
    if (pelangganId) {
      await prisma.piutang.deleteMany({ where: { pelangganId } }).catch(() => {});
      await prisma.transaksi.deleteMany({ where: { pelangganId } }).catch(() => {});
      await prisma.pelanggan.deleteMany({ where: { id: pelangganId } }).catch(() => {});
    }
    await app.close();
    await prisma.$disconnect();
  });

  it("kasbon manual menambah jumlah transaksi & total belanja pelanggan", async () => {
    const awal = await ambilStatistik();
    const baseTotalTransaksi = Number(awal.totalTransaksi);
    const baseTotalBelanja = Number(awal.totalBelanja);
    const baseJumlahPiutang = Number(awal.jumlahPiutang);

    const buat = await app.inject({
      method: "POST",
      url: "/api/piutang",
      headers: auth(),
      payload: {
        pelangganId,
        items: [{ namaItem: "Barang Kasbon Manual", qty: 2, harga: 50_000 }],
      },
    });
    expect(buat.statusCode).toBe(201);

    const sesudah = await ambilStatistik();
    expect(Number(sesudah.totalTransaksi)).toBe(baseTotalTransaksi + 1);
    expect(Number(sesudah.totalBelanja)).toBe(baseTotalBelanja + 100_000);
    expect(Number(sesudah.jumlahLangsung)).toBe(Number(awal.jumlahLangsung));
    expect(Number(sesudah.jumlahPiutang)).toBe(baseJumlahPiutang + 1);
    expect(Number(sesudah.totalPiutang)).toBe(Number(awal.totalPiutang) + 100_000);
    expect(Number(sesudah.jumlahTotal)).toBe(Number(awal.jumlahTotal) + 1);
    expect(Number(sesudah.sisaPiutang)).toBe(Number(awal.sisaPiutang) + 100_000);
    expect(Number(sesudah.frekuensi30)).toBe(Number(awal.frekuensi30) + 1);
    expect(sesudah.terakhirBelanja).toBeTruthy();
  });

  it("kasbon POS (Transaksi KASBON + Piutang) tidak dihitung ganda", async () => {
    if (!user) throw new Error("User OWNER tidak tersedia");
    const awal = await ambilStatistik();

    const trx = await prisma.transaksi.create({
      data: {
        kode: `TST-KSB-${Date.now()}`,
        userId: user.id,
        pelangganId,
        metodeBayar: "KASBON",
        paymentStatus: "PAID",
        paidAt: new Date(),
        subtotal: 50_000,
        total: 50_000,
        bayar: 0,
      },
    });
    await prisma.piutang.create({
      data: {
        kodeBon: `TST-BON-${Date.now()}`,
        pelangganId,
        transaksiId: trx.id,
        total: 50_000,
        sisa: 50_000,
        status: "BELUM_LUNAS",
        dibuatOlehId: user.id,
        items: {
          create: [{ namaItem: "Barang Kasbon POS", qty: 1, harga: 50_000, subtotal: 50_000 }],
        },
      },
    });

    const sesudah = await ambilStatistik();
    expect(Number(sesudah.jumlahLangsung)).toBe(Number(awal.jumlahLangsung));
    expect(Number(sesudah.jumlahPiutang)).toBe(Number(awal.jumlahPiutang) + 1);
    expect(Number(sesudah.totalPiutang)).toBe(Number(awal.totalPiutang) + 50_000);
    // Hanya +1 kunjungan (bukan +2 karena transaksi KASBON juga ada).
    expect(Number(sesudah.jumlahTotal)).toBe(Number(awal.jumlahTotal) + 1);
    expect(Number(sesudah.totalTransaksi)).toBe(Number(awal.totalTransaksi) + 1);
    expect(Number(sesudah.totalBelanja)).toBe(Number(awal.totalBelanja) + 50_000);
  });

  it("transaksi langsung dicatat terpisah dari piutang", async () => {
    if (!user) throw new Error("User OWNER tidak tersedia");
    const awal = await ambilStatistik();

    await prisma.transaksi.create({
      data: {
        kode: `TST-LGS-${Date.now()}`,
        userId: user.id,
        pelangganId,
        metodeBayar: "TUNAI",
        paymentStatus: "PAID",
        paidAt: new Date(),
        subtotal: 30_000,
        total: 30_000,
        bayar: 30_000,
      },
    });

    const sesudah = await ambilStatistik();
    expect(Number(sesudah.jumlahLangsung)).toBe(Number(awal.jumlahLangsung) + 1);
    expect(Number(sesudah.totalLangsung)).toBe(Number(awal.totalLangsung) + 30_000);
    expect(Number(sesudah.jumlahPiutang)).toBe(Number(awal.jumlahPiutang));
    expect(Number(sesudah.jumlahTotal)).toBe(Number(awal.jumlahTotal) + 1);
    expect(Number(sesudah.totalBelanja)).toBe(Number(awal.totalBelanja) + 30_000);
    expect(
      Number(sesudah.totalBelanja)
    ).toBe(Number(sesudah.totalLangsung) + Number(sesudah.totalPiutang));
  });
});
