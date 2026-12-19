-- CreateEnum
CREATE TYPE "TipeDokumenStok" AS ENUM ('MASUK', 'KELUAR', 'OPNAME');

-- CreateEnum
CREATE TYPE "AlasanKeluar" AS ENUM ('RUSAK', 'KADALUARSA', 'HILANG', 'RETUR', 'PAKAI_SENDIRI', 'LAINNYA');

-- CreateEnum
CREATE TYPE "StatusDokumenStok" AS ENUM ('SELESAI', 'DIBATALKAN', 'DRAFT');

-- CreateEnum
CREATE TYPE "TipeMutasiStok" AS ENUM ('AWAL', 'MASUK', 'KELUAR', 'OPNAME', 'PENJUALAN', 'PEMBATALAN');

-- AlterEnum
ALTER TYPE "StatusPiutang" ADD VALUE 'DIBATALKAN';

-- AlterTable
ALTER TABLE "PengaturanToko" ADD COLUMN     "blokirStokKurang" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "telepon" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierKategori" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "kategoriId" TEXT NOT NULL,

    CONSTRAINT "SupplierKategori_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierHari" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "hari" INTEGER NOT NULL,

    CONSTRAINT "SupplierHari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DokumenStok" (
    "id" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "tipe" "TipeDokumenStok" NOT NULL,
    "tanggal" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supplierId" TEXT,
    "alasan" "AlasanKeluar",
    "catatan" TEXT,
    "status" "StatusDokumenStok" NOT NULL DEFAULT 'SELESAI',
    "idempotencyKey" TEXT,
    "dibuatOlehId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DokumenStok_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DokumenStokItem" (
    "id" TEXT NOT NULL,
    "dokumenId" TEXT NOT NULL,
    "produkId" TEXT NOT NULL,
    "satuan" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "faktorKonversi" INTEGER NOT NULL DEFAULT 1,
    "qtyDasar" INTEGER NOT NULL,
    "hargaBeli" INTEGER,
    "stokSistem" INTEGER,
    "stokFisik" INTEGER,

    CONSTRAINT "DokumenStokItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MutasiStok" (
    "id" TEXT NOT NULL,
    "produkId" TEXT NOT NULL,
    "tipe" "TipeMutasiStok" NOT NULL,
    "qtyDasar" INTEGER NOT NULL,
    "stokSesudah" INTEGER NOT NULL,
    "referensiTipe" TEXT,
    "referensiId" TEXT,
    "keterangan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MutasiStok_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_nama_key" ON "Supplier"("nama");

-- CreateIndex
CREATE INDEX "Supplier_nama_idx" ON "Supplier"("nama");

-- CreateIndex
CREATE INDEX "SupplierKategori_kategoriId_idx" ON "SupplierKategori"("kategoriId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierKategori_supplierId_kategoriId_key" ON "SupplierKategori"("supplierId", "kategoriId");

-- CreateIndex
CREATE INDEX "SupplierHari_hari_idx" ON "SupplierHari"("hari");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierHari_supplierId_hari_key" ON "SupplierHari"("supplierId", "hari");

-- CreateIndex
CREATE UNIQUE INDEX "DokumenStok_kode_key" ON "DokumenStok"("kode");

-- CreateIndex
CREATE UNIQUE INDEX "DokumenStok_idempotencyKey_key" ON "DokumenStok"("idempotencyKey");

-- CreateIndex
CREATE INDEX "DokumenStok_tipe_tanggal_idx" ON "DokumenStok"("tipe", "tanggal");

-- CreateIndex
CREATE INDEX "DokumenStok_supplierId_idx" ON "DokumenStok"("supplierId");

-- CreateIndex
CREATE INDEX "DokumenStok_status_idx" ON "DokumenStok"("status");

-- CreateIndex
CREATE INDEX "DokumenStokItem_dokumenId_idx" ON "DokumenStokItem"("dokumenId");

-- CreateIndex
CREATE INDEX "DokumenStokItem_produkId_idx" ON "DokumenStokItem"("produkId");

-- CreateIndex
CREATE INDEX "MutasiStok_produkId_createdAt_idx" ON "MutasiStok"("produkId", "createdAt");

-- CreateIndex
CREATE INDEX "MutasiStok_referensiTipe_referensiId_idx" ON "MutasiStok"("referensiTipe", "referensiId");

-- CreateIndex
CREATE INDEX "Produk_nama_idx" ON "Produk"("nama");

-- CreateIndex
CREATE INDEX "Produk_kategori_idx" ON "Produk"("kategori");

-- CreateIndex
CREATE INDEX "Produk_stok_idx" ON "Produk"("stok");

-- AddForeignKey
ALTER TABLE "SupplierKategori" ADD CONSTRAINT "SupplierKategori_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierHari" ADD CONSTRAINT "SupplierHari_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DokumenStok" ADD CONSTRAINT "DokumenStok_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DokumenStokItem" ADD CONSTRAINT "DokumenStokItem_dokumenId_fkey" FOREIGN KEY ("dokumenId") REFERENCES "DokumenStok"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DokumenStokItem" ADD CONSTRAINT "DokumenStokItem_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MutasiStok" ADD CONSTRAINT "MutasiStok_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk"("id") ON DELETE CASCADE ON UPDATE CASCADE;
