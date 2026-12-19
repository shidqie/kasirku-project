-- Snapshot HPP per satuan dasar pada item transaksi.
ALTER TABLE "TransaksiItem" ADD COLUMN IF NOT EXISTS "hargaBeli" INTEGER;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TipePergerakanStok') THEN
        CREATE TYPE "TipePergerakanStok" AS ENUM ('SALDO_AWAL', 'MASUK', 'KELUAR', 'RETUR', 'PENYESUAIAN');
    END IF;
END $$;

-- Riwayat pergerakan stok dalam satuan dasar.
CREATE TABLE IF NOT EXISTS "PergerakanStok" (
    "id" TEXT NOT NULL,
    "produkId" TEXT NOT NULL,
    "tipe" "TipePergerakanStok" NOT NULL,
    "jumlah" INTEGER NOT NULL,
    "referensiId" TEXT,
    "keterangan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PergerakanStok_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PergerakanStok_produkId_createdAt_idx"
    ON "PergerakanStok"("produkId", "createdAt");

CREATE INDEX IF NOT EXISTS "PergerakanStok_createdAt_idx"
    ON "PergerakanStok"("createdAt");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'PergerakanStok_produkId_fkey'
    ) THEN
        ALTER TABLE "PergerakanStok"
            ADD CONSTRAINT "PergerakanStok_produkId_fkey"
            FOREIGN KEY ("produkId") REFERENCES "Produk"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- Saldo awal untuk produk yang sudah ada sebelum riwayat stok aktif.
INSERT INTO "PergerakanStok" ("id", "produkId", "tipe", "jumlah", "keterangan", "createdAt")
SELECT
    'saldo-awal-' || p."id",
    p."id",
    'SALDO_AWAL'::"TipePergerakanStok",
    p."stok",
    'Saldo awal sebelum riwayat pergerakan stok aktif',
    TIMESTAMP(3) '2000-01-01 00:00:00'
FROM "Produk" p
WHERE p."stok" <> 0
  AND NOT EXISTS (
      SELECT 1 FROM "PergerakanStok" ps WHERE ps."id" = 'saldo-awal-' || p."id"
  );
