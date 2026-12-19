-- AlterTable: samakan nama field satuan konversi dengan kontrak fitur
ALTER TABLE "ProdukSatuan" RENAME COLUMN "isiDasar" TO "faktorKonversi";
ALTER TABLE "ProdukSatuan" RENAME COLUMN "satuanDasar" TO "isDasar";

-- Unique satuan per produk
CREATE UNIQUE INDEX "ProdukSatuan_produkId_nama_key" ON "ProdukSatuan"("produkId", "nama");

-- Snapshot item transaksi: nama kolom diselaraskan
ALTER TABLE "TransaksiItem" RENAME COLUMN "namaSatuan" TO "satuan";
ALTER TABLE "TransaksiItem" RENAME COLUMN "stokDasarTerpakai" TO "qtyDasar";

-- Snapshot satuan konversi pada item kasbon
ALTER TABLE "PiutangItem" ADD COLUMN "satuanJualId" TEXT,
ADD COLUMN "satuan" TEXT NOT NULL DEFAULT 'pcs',
ADD COLUMN "faktorKonversi" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "qtyDasar" INTEGER NOT NULL DEFAULT 0;

UPDATE "PiutangItem" pi
SET "satuan" = p."satuan"
FROM "Produk" p
WHERE pi."produkId" = p."id";

UPDATE "PiutangItem"
SET "qtyDasar" = "qty" * "faktorKonversi"
WHERE "qtyDasar" = 0;

-- Backfill produk lama yang belum punya satuan dasar
INSERT INTO "ProdukSatuan" (
  "id", "produkId", "nama", "faktorKonversi", "hargaJual", "barcode",
  "isDasar", "aktif", "urutan", "createdAt", "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || p."id"),
  p."id",
  COALESCE(NULLIF(p."satuan", ''), 'pcs'),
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
