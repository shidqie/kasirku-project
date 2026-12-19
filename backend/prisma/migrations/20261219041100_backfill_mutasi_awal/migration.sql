-- Backfill kartu stok: setiap produk yang punya stok mendapat satu mutasi AWAL.
INSERT INTO "MutasiStok" ("id", "produkId", "tipe", "qtyDasar", "stokSesudah", "referensiTipe", "keterangan", "createdAt")
SELECT
  gen_random_uuid()::text,
  p."id",
  'AWAL'::"TipeMutasiStok",
  p."stok",
  p."stok",
  'BACKFILL',
  'Saldo awal (migrasi persediaan)',
  p."createdAt"
FROM "Produk" p
WHERE p."stok" <> 0
  AND NOT EXISTS (
    SELECT 1 FROM "MutasiStok" m WHERE m."produkId" = p."id" AND m."tipe" = 'AWAL'
  );
