import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { PrismaClient, Role, StatusAkun, StatusPiutang } from "@prisma/client";
import bcrypt from "bcryptjs";
import { permissionsForRole } from "../src/shared/permissions.js";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(moduleDir, "..");
const baseEnvPath = path.join(backendRoot, ".env");
const localEnvPath = path.join(backendRoot, ".env.local");

dotenv.config({ path: baseEnvPath });
if (existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath, override: true });
}

const prisma = new PrismaClient();

async function main() {
  const ownerHash = await bcrypt.hash("owner123", 10);
  const pinHash = await bcrypt.hash("123456", 10);
  const kasirHash = await bcrypt.hash("kasir123", 10);
  const adminHash = await bcrypt.hash("admin123", 10);

  await prisma.user.upsert({
    where: { email: "owner@kasirku.id" },
    update: {},
    create: {
      nama: "Pemilik Toko",
      email: "owner@kasirku.id",
      passwordHash: ownerHash,
      role: Role.OWNER,
      status: StatusAkun.ACTIVE,
      pinOwnerHash: pinHash,
      permissions: permissionsForRole(Role.OWNER),
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@kasirku.id" },
    update: { role: Role.ADMIN, status: StatusAkun.ACTIVE, aktif: true, permissions: permissionsForRole(Role.ADMIN) },
    create: {
      nama: "Admin Toko",
      email: "admin@kasirku.id",
      passwordHash: adminHash,
      role: Role.ADMIN,
      status: StatusAkun.ACTIVE,
      permissions: permissionsForRole(Role.ADMIN),
    },
  });

  await prisma.user.upsert({
    where: { email: "kasir@kasirku.id" },
    update: { permissions: permissionsForRole(Role.KASIR) },
    create: {
      nama: "Kasir Utama",
      email: "kasir@kasirku.id",
      passwordHash: kasirHash,
      role: Role.KASIR,
      status: StatusAkun.ACTIVE,
      permissions: permissionsForRole(Role.KASIR),
    },
  });

  await prisma.pengaturanToko.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      namaToko: "Warung Kasirku",
      alamat: "Jl. Raya Nusantara No. 12",
      telepon: "0812-3456-7890",
      strukFooter: "Terima kasih, selamat belanja kembali!",
    },
  });

  const produkSamples = [
    { sku: "BRS-001", barcode: "8991001001", nama: "Beras Premium 5kg", kategori: "Sembako", satuan: "karung", hargaBeli: 65000, hargaJual: 72000, stok: 25 },
    { sku: "MYK-002", barcode: "8991001002", nama: "Minyak Goreng 2L", kategori: "Sembako", satuan: "pouch", hargaBeli: 32000, hargaJual: 36500, stok: 40 },
    { sku: "GLA-003", barcode: "8991001003", nama: "Gula Pasir 1kg", kategori: "Sembako", satuan: "pack", hargaBeli: 15500, hargaJual: 18000, stok: 50 },
    { sku: "KPI-004", barcode: "8991001004", nama: "Kopi Tubruk Sachet", kategori: "Minuman", satuan: "renteng", hargaBeli: 11000, hargaJual: 14000, stok: 60 },
    { sku: "AIR-005", barcode: "8991001005", nama: "Air Mineral 600ml", kategori: "Minuman", satuan: "botol", hargaBeli: 2500, hargaJual: 4000, stok: 120 },
    { sku: "MIE-006", barcode: "8991001006", nama: "Mie Instan Goreng", kategori: "Makanan", satuan: "pcs", hargaBeli: 2700, hargaJual: 3500, stok: 200 },
  ];

  type SatuanSeed = {
    nama: string;
    faktorKonversi: number;
    hargaJual: number;
    barcode: string;
    isDasar?: boolean;
  };

  async function simpanSatuanJual(produkId: string, satuanJual: SatuanSeed[]) {
    await prisma.produkSatuan.deleteMany({ where: { produkId } });
    await prisma.produkSatuan.createMany({
      data: satuanJual.map((s, i) => ({
        produkId,
        nama: s.nama,
        faktorKonversi: s.faktorKonversi,
        hargaJual: s.hargaJual,
        barcode: s.barcode,
        isDasar: Boolean(s.isDasar),
        aktif: true,
        urutan: i,
      })),
    });
  }

  for (const p of produkSamples) {
    const produk = await prisma.produk.upsert({
      where: { sku: p.sku },
      update: {},
      create: p,
    });
    const punyaSatuan = await prisma.produkSatuan.count({ where: { produkId: produk.id } });
    if (punyaSatuan === 0) {
      await simpanSatuanJual(produk.id, [
        {
          nama: p.satuan,
          faktorKonversi: 1,
          hargaJual: p.hargaJual,
          barcode: p.barcode,
          isDasar: true,
        },
      ]);
    }
  }

  const produkMultiSatuan = [
    {
      sku: "MIE-051",
      barcode: "8998001001",
      nama: "Indomie Goreng Multi Satuan",
      kategori: "Makanan",
      satuan: "pcs",
      hargaBeli: 2700,
      hargaJual: 3500,
      stok: 120,
      stokMin: 20,
      satuanJual: [
        { nama: "pcs", faktorKonversi: 1, hargaJual: 3500, barcode: "8998001001", isDasar: true },
        { nama: "renceng", faktorKonversi: 5, hargaJual: 16500, barcode: "8998001002" },
        { nama: "pack", faktorKonversi: 10, hargaJual: 32000, barcode: "8998001003" },
        { nama: "dus", faktorKonversi: 40, hargaJual: 120000, barcode: "8998001004" },
      ] as SatuanSeed[],
    },
    {
      sku: "TEH-052",
      barcode: "8998001011",
      nama: "Teh Pucuk Harum 350ml Multi Satuan",
      kategori: "Minuman",
      satuan: "botol",
      hargaBeli: 3500,
      hargaJual: 5000,
      stok: 72,
      stokMin: 12,
      satuanJual: [
        { nama: "botol", faktorKonversi: 1, hargaJual: 5000, barcode: "8998001011", isDasar: true },
        { nama: "pack", faktorKonversi: 6, hargaJual: 28500, barcode: "8998001012" },
        { nama: "dus", faktorKonversi: 24, hargaJual: 108000, barcode: "8998001013" },
      ] as SatuanSeed[],
    },
    {
      sku: "SBN-053",
      barcode: "8998001021",
      nama: "Sunlight Cuci Piring 800ml Multi Satuan",
      kategori: "Kebutuhan Rumah",
      satuan: "pouch",
      hargaBeli: 12500,
      hargaJual: 16000,
      stok: 36,
      stokMin: 6,
      satuanJual: [
        { nama: "pouch", faktorKonversi: 1, hargaJual: 16000, barcode: "8998001021", isDasar: true },
        { nama: "renceng", faktorKonversi: 6, hargaJual: 90000, barcode: "8998001022" },
        { nama: "dus", faktorKonversi: 12, hargaJual: 175000, barcode: "8998001023" },
      ] as SatuanSeed[],
    },
  ];

  for (const p of produkMultiSatuan) {
    const { satuanJual, ...data } = p;
    const produk = await prisma.produk.upsert({
      where: { sku: p.sku },
      update: data,
      create: data,
    });
    await simpanSatuanJual(produk.id, satuanJual);
  }

  // Produk induk bervarian; tiap varian punya satuan jual & stok sendiri.
  const indukVarian = await prisma.produk.upsert({
    where: { sku: "CMY-000" },
    update: {
      nama: "Cimory Yogurt",
      merek: "Cimory",
      kategori: "Minuman",
      satuan: "botol",
      aktif: true,
    },
    create: {
      sku: "CMY-000",
      nama: "Cimory Yogurt",
      merek: "Cimory",
      kategori: "Minuman",
      satuan: "botol",
      hargaJual: 0,
      stok: 0,
      stokMin: 0,
      aktif: true,
    },
  });

  const varianContoh = [
    {
      sku: "CMY-STR-01",
      atribut: "Strawberry",
      barcode: "8998002001",
      hargaBeli: 6500,
      hargaJual: 8000,
      stok: 48,
      satuanJual: [
        { nama: "botol", faktorKonversi: 1, hargaJual: 8000, barcode: "8998002001", isDasar: true },
        { nama: "pack", faktorKonversi: 4, hargaJual: 30000, barcode: "8998002002" },
        { nama: "dus", faktorKonversi: 24, hargaJual: 170000, barcode: "8998002003" },
      ] as SatuanSeed[],
    },
    {
      sku: "CMY-BLU-02",
      atribut: "Blueberry",
      barcode: "8998002011",
      hargaBeli: 7000,
      hargaJual: 8500,
      stok: 36,
      satuanJual: [
        { nama: "botol", faktorKonversi: 1, hargaJual: 8500, barcode: "8998002011", isDasar: true },
        { nama: "pack", faktorKonversi: 4, hargaJual: 32000, barcode: "8998002012" },
        { nama: "dus", faktorKonversi: 24, hargaJual: 180000, barcode: "8998002013" },
      ] as SatuanSeed[],
    },
    {
      sku: "CMY-ORI-03",
      atribut: "Original",
      barcode: "8998002021",
      hargaBeli: 6500,
      hargaJual: 8000,
      stok: 24,
      satuanJual: [
        { nama: "botol", faktorKonversi: 1, hargaJual: 8000, barcode: "8998002021", isDasar: true },
        { nama: "pack", faktorKonversi: 4, hargaJual: 30000, barcode: "8998002022" },
        { nama: "dus", faktorKonversi: 24, hargaJual: 170000, barcode: "8998002023" },
      ] as SatuanSeed[],
    },
  ];

  for (const v of varianContoh) {
    const { satuanJual, ...data } = v;
    const isDasarNama =
      satuanJual.find((s) => s.isDasar)?.nama ?? "pcs";
    const produk = await prisma.produk.upsert({
      where: { sku: v.sku },
      update: {
        ...data,
        nama: v.atribut,
        satuan: isDasarNama,
        indukId: indukVarian.id,
      },
      create: {
        ...data,
        nama: v.atribut,
        satuan: isDasarNama,
        indukId: indukVarian.id,
        kategori: "Minuman",
        merek: "Cimory",
      },
    });
    await simpanSatuanJual(produk.id, satuanJual);
  }

  const pelanggan1 = await prisma.pelanggan.upsert({
    where: { id: "plg-budi" },
    update: {},
    create: {
      id: "plg-budi",
      kode: "PLG-001",
      nama: "Pak Budi",
      telepon: "081311112222",
      alamat: "RT 02 / RW 01",
      limitPiutang: 500000,
    },
  });

  await prisma.pelanggan.upsert({
    where: { id: "plg-sari" },
    update: {},
    create: {
      id: "plg-sari",
      kode: "PLG-002",
      nama: "Bu Sari",
      telepon: "081333334444",
      alamat: "RT 04 / RW 02",
      limitPiutang: 300000,
    },
  });

  await prisma.piutang.upsert({
    where: { kodeBon: "BON-2026-0001" },
    update: {},
    create: {
      kodeBon: "BON-2026-0001",
      pelangganId: pelanggan1.id,
      total: 90000,
      terbayar: 0,
      sisa: 90000,
      status: StatusPiutang.BELUM_LUNAS,
      catatan: "Kasbon sembako mingguan",
      items: {
        create: [
          { namaItem: "Beras Premium 5kg", qty: 1, harga: 72000, subtotal: 72000 },
          { namaItem: "Gula Pasir 1kg", qty: 1, harga: 18000, subtotal: 18000 },
        ],
      },
    },
  });

  // ---- Persediaan: supplier contoh + dokumen stok ----
  const supplierContoh = [
    {
      nama: "PT Sumber Pangan Nusantara",
      telepon: "+6281212345678",
      kategori: ["Sembako", "Makanan", "Minuman"],
      hari: [0, 3],
    },
    {
      nama: "CV Makmur Jaya Distribusi",
      telepon: "+6281355566677",
      kategori: ["Kebutuhan Rumah", "Minuman"],
      hari: [1, 4],
    },
    {
      nama: "Toko Grosir Berkah",
      telepon: "+6281877788899",
      kategori: ["Makanan", "Sembako"],
      hari: [2, 5],
    },
  ] as const;

  for (const sc of supplierContoh) {
    const ada = await prisma.supplier.findUnique({ where: { nama: sc.nama } });
    if (ada) {
      await prisma.supplierKategori.deleteMany({ where: { supplierId: ada.id } });
      await prisma.supplierHari.deleteMany({ where: { supplierId: ada.id } });
      await prisma.supplierKategori.createMany({
        data: sc.kategori.map((k) => ({ supplierId: ada.id, kategoriId: k })),
      });
      await prisma.supplierHari.createMany({ data: sc.hari.map((h) => ({ supplierId: ada.id, hari: h })) });
    } else {
      await prisma.supplier.create({
        data: {
          nama: sc.nama,
          telepon: sc.telepon,
          kategori: { create: sc.kategori.map((k) => ({ kategoriId: k })) },
          hari: { create: sc.hari.map((h) => ({ hari: h })) },
        },
      });
    }
  }

  const supplierUtama = await prisma.supplier.findUnique({ where: { nama: supplierContoh[0].nama } });
  const userOwner = await prisma.user.findUnique({ where: { email: "owner@kasirku.id" } });
  const beras = await prisma.produk.findUnique({ where: { sku: "BRS-001" } });
  const minyak = await prisma.produk.findUnique({ where: { sku: "MYK-002" } });
  if (supplierUtama && userOwner && beras && minyak) {
    const contohDokumen = [
      {
        kode: "BM-260101-0001",
        tipe: "MASUK" as const,
        supplierId: supplierUtama.id,
        nomorFaktur: "INV/2026/001",
        catatan: "Contoh barang masuk",
        items: [
          { produkId: beras.id, satuan: "karung", qty: 10, faktorKonversi: 1, qtyDasar: 10, hargaBeli: 65000 },
          { produkId: minyak.id, satuan: "pouch", qty: 12, faktorKonversi: 1, qtyDasar: 12, hargaBeli: 32000 },
        ],
      },
      {
        kode: "BK-260102-0001",
        tipe: "KELUAR" as const,
        alasan: "RUSAK" as const,
        catatan: "Contoh barang keluar karena rusak",
        items: [{ produkId: minyak.id, satuan: "pouch", qty: 1, faktorKonversi: 1, qtyDasar: 1 }],
      },
    ];
    for (const d of contohDokumen) {
      const ada = await prisma.dokumenStok.findUnique({ where: { kode: d.kode } });
      if (!ada) {
        const { items, ...data } = d;
        await prisma.dokumenStok.create({
          data: {
            ...data,
            tanggal: new Date(d.kode.startsWith("BM") ? "2026-01-01T09:00:00+07:00" : "2026-01-02T10:00:00+07:00"),
            status: "SELESAI",
            dibuatOlehId: userOwner.id,
            items: { create: items },
          },
        });
      }
    }
  }

  console.log("Seed selesai!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
