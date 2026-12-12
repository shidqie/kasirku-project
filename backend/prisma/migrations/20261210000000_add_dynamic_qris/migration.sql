-- CreateEnum
CREATE TYPE "QrisJenis" AS ENUM ('DINAMIS', 'STATIS');

-- AlterEnum (tambah status refund transaksi & pembayaran)
ALTER TYPE "TransactionPaymentStatus" ADD VALUE IF NOT EXISTS 'REFUND';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';

-- AlterTable Transaksi: flag verifikasi nominal & alasan batal
ALTER TABLE "Transaksi"
  ADD COLUMN IF NOT EXISTS "perluVerifikasi" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "alasanBatal" TEXT;

-- AlterTable Payment: hasil provider + transaksi nullable (pembayaran yatim)
ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "jenis" "QrisJenis" NOT NULL DEFAULT 'STATIS',
  ADD COLUMN IF NOT EXISTS "referensiProvider" TEXT,
  ADD COLUMN IF NOT EXISTS "nomorReferensi" TEXT,
  ADD COLUMN IF NOT EXISTS "issuer" TEXT,
  ADD COLUMN IF NOT EXISTS "namaPembayar" TEXT,
  ADD COLUMN IF NOT EXISTS "kedaluwarsaPada" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "dibayarPada" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "payloadMentah" JSONB,
  ALTER COLUMN "transactionId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_referensiProvider_key" ON "Payment"("referensiProvider");
CREATE INDEX IF NOT EXISTS "Payment_jenis_idx" ON "Payment"("jenis");
