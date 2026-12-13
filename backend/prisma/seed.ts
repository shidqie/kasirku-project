import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { PrismaClient, Role, StatusAkun, StatusPiutang } from "@prisma/client";
import bcrypt from "bcryptjs";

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
      permissions: ["*"],
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@kasirku.id" },
    update: { role: Role.ADMIN, status: StatusAkun.ACTIVE, aktif: true },
    create: {
      nama: "Admin Toko",
      email: "admin@kasirku.id",
      passwordHash: adminHash,
      role: Role.ADMIN,
      status: StatusAkun.ACTIVE,
      permissions: ["*"],
    },
  });

  await prisma.user.upsert({
    where: { email: "kasir@kasirku.id" },
    update: {},
    create: {
      nama: "Kasir Utama",
      email: "kasir@kasirku.id",
      passwordHash: kasirHash,
      role: Role.KASIR,
      status: StatusAkun.ACTIVE,
      permissions: ["pos:create", "piutang:read", "piutang:pay", "produk:read"],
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

  for (const p of produkSamples) {
    await prisma.produk.upsert({
      where: { sku: p.sku },
      update: {},
      create: p,
    });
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
