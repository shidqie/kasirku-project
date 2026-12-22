-- Item transaksi manual (kasbon) boleh tidak merujuk produk master.
ALTER TABLE "TransaksiItem" ALTER COLUMN "produkId" DROP NOT NULL;

-- Tautkan kasbon manual lama ke transaksi riwayat supaya ikut tampil di Riwayat Transaksi.
INSERT INTO "Transaksi" (
  "id", "kode", "userId", "pelangganId", "metodeBayar", "paymentStatus", "paidAt",
  "subtotal", "diskon", "total", "bayar", "kembalian", "catatan",
  "perluVerifikasi", "alasanBatal", "clientRef", "createdAt"
)
SELECT
  'trx-kasbon-' || p."id",
  'TRX-KASBON-' || p."kodeBon",
  COALESCE(
    p."dibuatOlehId",
    (SELECT u."id" FROM "User" u ORDER BY u."createdAt" ASC LIMIT 1)
  ),
  p."pelangganId",
  'KASBON'::"MetodeBayar",
  CASE WHEN p."status" = 'DIBATALKAN' THEN 'CANCELLED' ELSE 'PAID' END::"TransactionPaymentStatus",
  CASE WHEN p."status" = 'DIBATALKAN' THEN NULL ELSE p."createdAt" END,
  p."total", 0, p."total", 0, 0, p."catatan",
  false, NULL, 'kasbon-manual:' || p."id", p."createdAt"
FROM "Piutang" p
WHERE p."transaksiId" IS NULL
  AND EXISTS (SELECT 1 FROM "User")
  AND NOT EXISTS (
    SELECT 1 FROM "Transaksi" t WHERE t."id" = 'trx-kasbon-' || p."id"
  );

INSERT INTO "TransaksiItem" (
  "id", "transaksiId", "produkId", "namaProduk", "qty", "harga", "subtotal",
  "hargaBeli", "satuanJualId", "satuan", "jumlahJual", "faktorKonversi", "hargaSatuan", "qtyDasar"
)
SELECT
  'ti-' || pi."id",
  'trx-kasbon-' || p."id",
  pi."produkId",
  pi."namaItem",
  pi."qty",
  pi."harga",
  pi."subtotal",
  pr."hargaBeli",
  pi."satuanJualId",
  pi."satuan",
  pi."qty",
  pi."faktorKonversi",
  pi."harga",
  pi."qtyDasar"
FROM "PiutangItem" pi
JOIN "Piutang" p ON p."id" = pi."piutangId"
JOIN "Transaksi" t ON t."id" = 'trx-kasbon-' || p."id"
LEFT JOIN "Produk" pr ON pr."id" = pi."produkId"
WHERE p."transaksiId" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "TransaksiItem" ti WHERE ti."id" = 'ti-' || pi."id"
  );

UPDATE "Piutang" p
SET "transaksiId" = 'trx-kasbon-' || p."id"
WHERE p."transaksiId" IS NULL
  AND EXISTS (
    SELECT 1 FROM "Transaksi" t WHERE t."id" = 'trx-kasbon-' || p."id"
  );
