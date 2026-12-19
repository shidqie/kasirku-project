-- Foto produk dan penanda penghapusan logis untuk produk yang punya riwayat transaksi.
ALTER TABLE "Produk" ADD COLUMN IF NOT EXISTS "foto" TEXT;
ALTER TABLE "Produk" ADD COLUMN IF NOT EXISTS "dihapus" BOOLEAN NOT NULL DEFAULT false;
