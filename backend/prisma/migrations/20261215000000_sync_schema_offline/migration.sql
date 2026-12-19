-- Menyelaraskan schema dengan kode: username pengguna, bukti pembayaran piutang,
-- dan relasi idempotency key. Ditulis idempoten karena sebagian objek sudah
-- dibuat manual di database pengembangan.

ALTER TABLE "PembayaranPiutang" ADD COLUMN IF NOT EXISTS "buktiUrl" TEXT;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'idempotency_keys_user_id_fkey'
  ) THEN
    ALTER TABLE "idempotency_keys"
      ADD CONSTRAINT "idempotency_keys_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_idempotency_keys_user_id')
     AND NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idempotency_keys_user_id_idx') THEN
    ALTER INDEX "idx_idempotency_keys_user_id" RENAME TO "idempotency_keys_user_id_idx";
  END IF;
END $$;
