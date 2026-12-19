-- AlterTable
ALTER TABLE "Produk" ADD COLUMN     "atribut" TEXT,
ADD COLUMN     "indukId" TEXT,
ADD COLUMN     "merek" TEXT;

-- AlterTable
ALTER TABLE "TransaksiItem" ADD COLUMN     "faktorKonversi" INTEGER,
ADD COLUMN     "hargaSatuan" INTEGER,
ADD COLUMN     "jumlahJual" INTEGER,
ADD COLUMN     "namaSatuan" TEXT,
ADD COLUMN     "produkIndukId" TEXT,
ADD COLUMN     "satuanJualId" TEXT,
ADD COLUMN     "stokDasarTerpakai" INTEGER;

-- CreateTable
CREATE TABLE "ProdukSatuan" (
    "id" TEXT NOT NULL,
    "produkId" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "isiDasar" INTEGER NOT NULL DEFAULT 1,
    "hargaJual" INTEGER NOT NULL,
    "barcode" TEXT,
    "satuanDasar" BOOLEAN NOT NULL DEFAULT false,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProdukSatuan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProdukSatuan_barcode_key" ON "ProdukSatuan"("barcode");

-- CreateIndex
CREATE INDEX "ProdukSatuan_produkId_idx" ON "ProdukSatuan"("produkId");

-- CreateIndex
CREATE INDEX "Produk_indukId_idx" ON "Produk"("indukId");

-- AddForeignKey
ALTER TABLE "Produk" ADD CONSTRAINT "Produk_indukId_fkey" FOREIGN KEY ("indukId") REFERENCES "Produk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProdukSatuan" ADD CONSTRAINT "ProdukSatuan_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: setiap produk lama mendapat satu satuan dasar (isi 1).
INSERT INTO "ProdukSatuan" (
  "id", "produkId", "nama", "isiDasar", "hargaJual", "barcode",
  "satuanDasar", "aktif", "urutan", "createdAt", "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || p."id"),
  p."id",
  p."satuan",
  1,
  p."hargaJual",
  p."barcode",
  true,
  true,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Produk" p
WHERE NOT EXISTS (SELECT 1 FROM "ProdukSatuan" ps WHERE ps."produkId" = p."id");

-- Backfill: item transaksi lama memakai satuan dasar dengan konversi 1.
UPDATE "TransaksiItem" ti
SET
  "satuanJualId" = ps."id",
  "namaSatuan" = ps."nama",
  "jumlahJual" = ti."qty",
  "faktorKonversi" = 1,
  "hargaSatuan" = ti."harga",
  "stokDasarTerpakai" = ti."qty"
FROM "ProdukSatuan" ps
WHERE ps."produkId" = ti."produkId"
  AND ps."satuanDasar" = true
  AND ti."jumlahJual" IS NULL;
