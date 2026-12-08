-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "QrisType" AS ENUM ('STATIC');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'WAITING_VERIFICATION', 'SUCCESS', 'REJECTED', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "TransactionPaymentStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- AlterTable Transaksi (backward compatible: existing rows default to PAID)
ALTER TABLE "Transaksi"
ADD COLUMN IF NOT EXISTS "paymentStatus" "TransactionPaymentStatus" NOT NULL DEFAULT 'PAID',
ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);

-- AlterTable PengaturanToko
ALTER TABLE "PengaturanToko"
ADD COLUMN IF NOT EXISTS "qrisEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "qrisImageKey" TEXT,
ADD COLUMN IF NOT EXISTS "qrisMerchantName" TEXT,
ADD COLUMN IF NOT EXISTS "qrisInstruction" TEXT NOT NULL DEFAULT 'Scan QRIS menggunakan aplikasi pembayaran Anda.',
ADD COLUMN IF NOT EXISTS "qrisMaxFileSizeMb" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN IF NOT EXISTS "cashEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "kasbonEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable Payment
CREATE TABLE IF NOT EXISTS "Payment" (
    "id" TEXT NOT NULL,
    "paymentReference" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "MetodeBayar" NOT NULL DEFAULT 'QRIS',
    "qrisType" "QrisType" DEFAULT 'STATIC',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "proofUrl" TEXT,
    "proofUploadedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_paymentReference_key" ON "Payment"("paymentReference");
CREATE INDEX IF NOT EXISTS "Payment_transactionId_idx" ON "Payment"("transactionId");
CREATE INDEX IF NOT EXISTS "Payment_status_idx" ON "Payment"("status");
CREATE INDEX IF NOT EXISTS "Payment_createdAt_idx" ON "Payment"("createdAt");

-- AddForeignKey
ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_transactionId_fkey"
FOREIGN KEY ("transactionId") REFERENCES "Transaksi"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_verifiedBy_fkey"
FOREIGN KEY ("verifiedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
