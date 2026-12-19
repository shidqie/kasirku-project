import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { prisma } from "../../shared/db.js";
import { settleQrisResult } from "../payments/payments.service.js";

/**
 * Integrasi laporan: transaksi tunai, QRIS, kasbon, cicilan piutang,
 * satuan eceran + renceng, perubahan harga, retur, serta pencocokan
 * ringkasan dengan detail transaksi dan pergerakan stok.
 */
describe("Laporan Penjualan, Keuangan, Persediaan, dan Piutang", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token = "";
  let userId = "";
  let produkId = "";
  let pcsSatuanId = "";
  let rencengSatuanId = "";
  let pelangganId = "";
  let piutangId = "";
  const trxIds: string[] = [];
  const stamp = Date.now();
  let originalPengaturan: {
    qrisEnabled: boolean;
    qrisImageKey: string | null;
    cashEnabled: boolean;
    kasbonEnabled: boolean;
  } | null = null;

  const auth = () => ({ authorization: `Bearer ${token}` });

  async function createTrx(payload: Record<string, unknown>) {
    const res = await app.inject({
      method: "POST",
      url: "/api/transaksi",
      headers: auth(),
      payload,
    });
    expect(res.statusCode).toBe(201);
    const data = res.json().data;
    trxIds.push(data.id);
    return data as {
      id: string;
      kode: string;
      total: number;
      paymentStatus: string;
      payment?: { id: string; referensiProvider?: string };
    };
  }

  async function getLaporan(
    path: string,
    params: Record<string, string | number>
  ) {
    const search = new URLSearchParams(
      Object.entries(params).map(([key, value]) => [key, String(value)])
    );
    const res = await app.inject({
      method: "GET",
      url: `/api/laporan/${path}?${search.toString()}`,
      headers: auth(),
    });
    expect(res.statusCode).toBe(200);
    return res.json().data;
  }

  beforeAll(async () => {
    app = await buildApp();

    const admin =
      (await prisma.user.findFirst({
        where: { role: "ADMIN", aktif: true, status: "ACTIVE" },
      })) ??
      (await prisma.user.findFirst({ where: { aktif: true, status: "ACTIVE" } }));
    if (!admin) throw new Error("Test butuh user aktif dari database.");
    userId = admin.id;
    token = app.jwt.sign({
      id: admin.id,
      email: admin.email,
      nama: admin.nama,
      role: "OWNER",
      permissions: ["*"],
      tokenVersion: admin.tokenVersion,
    });

    const cfg = await prisma.pengaturanToko.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });
    originalPengaturan = {
      qrisEnabled: cfg.qrisEnabled,
      qrisImageKey: cfg.qrisImageKey,
      cashEnabled: cfg.cashEnabled,
      kasbonEnabled: cfg.kasbonEnabled,
    };
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: {
        qrisEnabled: true,
        qrisImageKey: cfg.qrisImageKey ?? "settings/qris/test-qris.png",
        cashEnabled: true,
        kasbonEnabled: true,
      },
    });

    const produkRes = await app.inject({
      method: "POST",
      url: "/api/produk",
      headers: auth(),
      payload: {
        sku: `TST-LAP-${stamp}`,
        nama: `Produk Uji Laporan ${stamp}`,
        kategori: "Uji Laporan",
        satuan: "pcs",
        hargaBeli: 6000,
        hargaJual: 10000,
        stok: 100,
        stokMin: 100,
        satuanJual: [
          {
            nama: "pcs",
            faktorKonversi: 1,
            hargaJual: 10000,
            isDasar: true,
          },
          {
            nama: "renceng",
            faktorKonversi: 5,
            hargaJual: 45000,
          },
        ],
      },
    });
    expect(produkRes.statusCode).toBe(201);
    const produk = produkRes.json().data;
    produkId = produk.id;
    pcsSatuanId = produk.satuanJual.find((s: { nama: string }) => s.nama === "pcs").id;
    rencengSatuanId = produk.satuanJual.find(
      (s: { nama: string }) => s.nama === "renceng"
    ).id;

    const pelanggan = await prisma.pelanggan.create({
      data: {
        kode: `TST-LAP-${stamp}`,
        nama: `Pelanggan Uji Laporan ${stamp}`,
        limitPiutang: 1_000_000,
      },
    });
    pelangganId = pelanggan.id;
  });

  afterAll(async () => {
    const pembayaran = await prisma.pembayaranPiutang.findMany({
      where: { piutang: { pelangganId } },
      select: { id: true },
    });
    if (pembayaran.length > 0) {
      await prisma.mutasiKas.deleteMany({
        where: { referensiId: { in: pembayaran.map((p) => p.id) } },
      });
    }
    await prisma.auditLog.deleteMany({
      where: {
        entitasId: {
          in: [produkId, pelangganId, piutangId, ...trxIds].filter(Boolean),
        },
      },
    });
    await prisma.payment.deleteMany({
      where: { transactionId: { in: trxIds } },
    });
    await prisma.transaksi.deleteMany({ where: { id: { in: trxIds } } });
    await prisma.piutang.deleteMany({ where: { pelangganId } });
    await prisma.riwayatHarga.deleteMany({ where: { produkId } });
    await prisma.produk.deleteMany({ where: { id: produkId } });
    await prisma.pelanggan.deleteMany({ where: { id: pelangganId } });

    if (originalPengaturan) {
      await prisma.pengaturanToko
        .update({
          where: { id: "default" },
          data: originalPengaturan,
        })
        .catch(() => {});
    }
    await app.close();
    await prisma.$disconnect();
  });

  it("mencatat transaksi tunai eceran + renceng, QRIS, kasbon, dan perubahan harga", async () => {
    // 1) Tunai: 2 pcs + 1 renceng, diskon Rp 5.000.
    const tunai = await createTrx({
      metodeBayar: "TUNAI",
      bayar: 60000,
      diskon: 5000,
      items: [
        { produkId, qty: 2, satuanJualId: pcsSatuanId },
        { produkId, qty: 1, satuanJualId: rencengSatuanId },
      ],
    });
    expect(tunai.total).toBe(60000);

    // 2) QRIS: 1 pcs, baru mengurangi stok setelah settlement PAID.
    const qris = await createTrx({
      metodeBayar: "QRIS",
      items: [{ produkId, qty: 1, satuanJualId: pcsSatuanId }],
    });
    expect(qris.payment?.referensiProvider).toBeTruthy();
    const settled = await settleQrisResult({
      referensiProvider: qris.payment!.referensiProvider!,
      nominal: qris.total,
      status: "PAID",
      nomorReferensi: `LAP-${stamp}`,
    });
    expect(settled.transaksi?.paymentStatus).toBe("PAID");

    // 3) Kasbon: 2 pcs, lalu bayar sebagian Rp 5.000.
    const kasbon = await createTrx({
      metodeBayar: "KASBON",
      pelangganId,
      items: [{ produkId, qty: 2, satuanJualId: pcsSatuanId }],
    });
    expect(kasbon.total).toBe(20000);
    const piutang = await prisma.piutang.findUnique({
      where: { transaksiId: kasbon.id },
    });
    expect(piutang).toBeTruthy();
    piutangId = piutang!.id;

    const bayarRes = await app.inject({
      method: "POST",
      url: `/api/piutang/${pelangganId}/bayar`,
      headers: auth(),
      payload: {
        mode: "PER_NOTA",
        piutangId,
        jumlah: 5000,
        uangDiterima: 5000,
        metode: "TUNAI",
        idempotencyKey: `lap-${stamp}-bayar`,
      },
    });
    expect(bayarRes.statusCode).toBe(200);

    // 4) Ubah harga jual menjadi Rp 12.000, lalu jual 1 pcs.
    const ubahRes = await app.inject({
      method: "PATCH",
      url: `/api/produk/${produkId}`,
      headers: auth(),
      payload: { hargaJual: 12000 },
    });
    expect(ubahRes.statusCode).toBe(200);
    const setelahNaik = await createTrx({
      metodeBayar: "TUNAI",
      bayar: 12000,
      items: [{ produkId, qty: 1, satuanJualId: pcsSatuanId }],
    });
    expect(setelahNaik.total).toBe(12000);

    // 5) Retur transaksi tunai pertama: stok kembali 7 satuan dasar.
    const refundRes = await app.inject({
      method: "POST",
      url: `/api/transaksi/${tunai.id}/refund`,
      headers: auth(),
      payload: { alasan: "Uji retur laporan", idempotencyKey: `lap-${stamp}-refund` },
    });
    expect(refundRes.statusCode).toBe(200);
    expect(refundRes.json().data.paymentStatus).toBe("REFUND");

    const produk = await prisma.produk.findUniqueOrThrow({ where: { id: produkId } });
    expect(produk.stok).toBe(96);

    const piutangSetelah = await prisma.piutang.findUniqueOrThrow({ where: { id: piutangId } });
    expect(piutangSetelah.total).toBe(20000);
    expect(piutangSetelah.terbayar).toBe(5000);
    expect(piutangSetelah.sisa).toBe(15000);
    expect(piutangSetelah.status).toBe("SEBAGIAN");
  });

  it("laporan penjualan cocok dengan detail transaksi dan tidak terpengaruh perubahan harga", async () => {
    const data = await getLaporan("penjualan", {
      preset: "hari_ini",
      produkId,
    });

    expect(data.ringkasan.totalPenjualan).toBe(107000);
    expect(data.ringkasan.diskon).toBe(5000);
    expect(data.ringkasan.retur).toBe(60000);
    expect(data.ringkasan.penjualanBersih).toBe(42000);
    expect(data.ringkasan.hppTersedia).toBe(true);
    expect(data.ringkasan.hpp).toBe(24000);
    expect(data.ringkasan.labaKotor).toBe(18000);
    expect(data.ringkasan.jumlahTransaksi).toBe(4);
    expect(data.ringkasan.status.berhasil).toBe(3);
    expect(data.ringkasan.status.retur).toBe(1);
    expect(data.ringkasan.penjualanKredit).toBe(20000);
    expect(data.ringkasan.penerimaanPenjualan).toBe(22000);
    expect(data.ringkasan.penerimaanPiutang).toBe(5000);
    expect(data.ringkasan.totalPenerimaanUang).toBe(27000);

    // Produk terlaris hanya dari transaksi berhasil (retur tidak ikut).
    expect(data.produkTerlaris).toHaveLength(1);
    expect(data.produkTerlaris[0].namaSatuan).toBe("pcs");
    expect(data.produkTerlaris[0].jumlahTerjual).toBe(4);
    expect(data.produkTerlaris[0].stokKeluar).toBe(4);
    expect(data.produkTerlaris[0].totalPenjualan).toBe(42000);
    expect(data.produkTerlaris[0].hargaRataRata).toBe(10500);
    expect(data.produkTerlaris[0].labaKotor).toBe(18000);

    // Transaksi setelah kenaikan harga memakai harga baru; transaksi lama tetap snapshot lama.
    const transaksi = data.transaksi as Array<{
      id: string;
      total: number;
      paymentStatus: string;
      item: Array<{ harga: number; namaSatuan: string }>;
    }>;
    expect(transaksi).toHaveLength(4);
    expect(transaksi.find((t) => t.id === trxIds[3])?.total).toBe(12000);
    expect(transaksi.find((t) => t.id === trxIds[3])?.item[0].harga).toBe(12000);
    expect(transaksi.find((t) => t.id === trxIds[0])?.paymentStatus).toBe("REFUND");

    // Filter status BERHASIL mengeluarkan transaksi retur.
    const berhasil = await getLaporan("penjualan", {
      preset: "hari_ini",
      produkId,
      status: "BERHASIL",
    });
    expect(berhasil.ringkasan.totalPenjualan).toBe(42000);
    expect(berhasil.ringkasan.retur).toBe(0);
    expect(berhasil.ringkasan.diskon).toBe(0);
    expect(berhasil.ringkasan.penjualanBersih).toBe(42000);
    expect(berhasil.ringkasan.jumlahTransaksi).toBe(3);

    // Filter metode KASBON hanya menghitung transaksi kasbon.
    const kasbon = await getLaporan("penjualan", {
      preset: "hari_ini",
      produkId,
      metode: "KASBON",
    });
    expect(kasbon.ringkasan.totalPenjualan).toBe(20000);
    expect(kasbon.ringkasan.penjualanBersih).toBe(20000);
    expect(kasbon.ringkasan.jumlahTransaksi).toBe(1);
    expect(kasbon.produkTerlaris[0].jumlahTerjual).toBe(2);

    // Filter kasir.
    const perKasir = await getLaporan("penjualan", {
      preset: "hari_ini",
      produkId,
      kasirId: userId,
    });
    expect(perKasir.ringkasan.penjualanBersih).toBe(42000);

    const keuangan = await getLaporan("keuangan", {
      preset: "hari_ini",
      produkId,
    });
    expect(keuangan.ringkasan.penjualanBersih).toBe(42000);
    expect(keuangan.ringkasan.labaKotor).toBe(18000);
    expect(keuangan.transaksi).toHaveLength(4);
  });

  it("laporan persediaan memakai riwayat pergerakan stok dan filter transaksi", async () => {
    const data = await getLaporan("persediaan", {
      preset: "hari_ini",
      produkId,
    });
    expect(data.produk).toHaveLength(1);
    const row = data.produk[0];
    expect(row.stokAwal).toBe(0);
    expect(row.barangMasuk).toBe(100);
    expect(row.barangKeluar).toBe(11);
    expect(row.retur).toBe(7);
    expect(row.penyesuaian).toBe(0);
    expect(row.stokAkhir).toBe(96);
    expect(row.hargaBeli).toBe(6000);
    expect(row.nilaiPersediaan).toBe(576000);
    expect(row.stokMenipis).toBe(true);
    expect(data.ringkasan.totalStokAkhir).toBe(96);
    expect(data.ringkasan.jumlahStokMenipis).toBe(1);

    // Pergerakan: saldo/masuk awal + 4 penjualan + 1 retur.
    expect(data.pergerakan).toHaveLength(6);
    expect(data.pergerakan.filter((p: { tipe: string }) => p.tipe === "RETUR")).toHaveLength(1);
    expect(data.pergerakan.filter((p: { tipe: string }) => p.tipe === "KELUAR")).toHaveLength(4);

    // Filter metode KASBON: mutasi awal tetap, hanya KELUAR kasbon yang dihitung.
    const kasbon = await getLaporan("persediaan", {
      preset: "hari_ini",
      produkId,
      metode: "KASBON",
    });
    expect(kasbon.produk[0].barangMasuk).toBe(100);
    expect(kasbon.produk[0].barangKeluar).toBe(2);
    expect(kasbon.produk[0].retur).toBe(0);
    expect(kasbon.produk[0].stokAkhir).toBe(98);
    expect(kasbon.pergerakan).toHaveLength(2);
  });

  it("laporan piutang menampilkan bon, pembayaran sebagian, sisa, dan riwayat", async () => {
    const data = await getLaporan("piutang", {
      preset: "hari_ini",
      produkId,
    });
    expect(data.ringkasan.totalTagihan).toBe(20000);
    expect(data.ringkasan.totalTerbayar).toBe(5000);
    expect(data.ringkasan.totalSisa).toBe(15000);
    expect(data.ringkasan.jumlahBon).toBe(1);
    expect(data.ringkasan.sebagian).toBe(1);
    expect(data.ringkasan.jumlahPelangganBelumLunas).toBe(1);
    expect(data.piutang).toHaveLength(1);

    const bon = data.piutang[0];
    expect(bon.namaPelanggan).toContain("Pelanggan Uji Laporan");
    expect(bon.status).toBe("SEBAGIAN");
    expect(bon.totalTagihan).toBe(20000);
    expect(bon.terbayar).toBe(5000);
    expect(bon.sisa).toBe(15000);
    expect(bon.items).toHaveLength(1);
    expect(bon.items[0].namaItem).toContain("Produk Uji Laporan");
    expect(bon.riwayatPembayaran).toHaveLength(1);
    expect(bon.riwayatPembayaran[0].jumlah).toBe(5000);
    expect(bon.riwayatPembayaran[0].metode).toBe("TUNAI");

    const sebagian = await getLaporan("piutang", {
      preset: "hari_ini",
      produkId,
      statusPiutang: "SEBAGIAN",
    });
    expect(sebagian.piutang).toHaveLength(1);

    const lunas = await getLaporan("piutang", {
      preset: "hari_ini",
      produkId,
      statusPiutang: "LUNAS",
    });
    expect(lunas.piutang).toHaveLength(0);
  });

  it("ekspor CSV dan PDF mengikuti filter yang sama", async () => {
    const csvRes = await app.inject({
      method: "GET",
      url: `/api/laporan/export?jenis=penjualan&format=csv&preset=hari_ini&produkId=${produkId}&metode=KASBON`,
      headers: auth(),
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.headers["content-disposition"]).toContain("attachment");
    expect(csvRes.body).toContain("Total Penjualan,20000");
    expect(csvRes.body).toContain("Penjualan Bersih,20000");

    const htmlRes = await app.inject({
      method: "GET",
      url: `/api/laporan/export?jenis=piutang&format=pdf&preset=hari_ini&produkId=${produkId}`,
      headers: auth(),
    });
    expect(htmlRes.statusCode).toBe(200);
    expect(htmlRes.headers["content-type"]).toContain("text/html");
    expect(htmlRes.body).toContain("Laporan Piutang");
    expect(htmlRes.body).toContain("15000");
  });
});
