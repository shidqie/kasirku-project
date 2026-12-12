-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'ADMIN', 'KASIR');

-- CreateEnum
CREATE TYPE "MetodeBayar" AS ENUM ('TUNAI', 'QRIS', 'KASBON', 'TRANSFER');

-- CreateEnum
CREATE TYPE "StatusPiutang" AS ENUM ('BELUM_LUNAS', 'SEBAGIAN', 'LUNAS');

-- CreateEnum
CREATE TYPE "StatusPelanggan" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "QrisType" AS ENUM ('STATIC');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'WAITING_VERIFICATION', 'SUCCESS', 'REJECTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TransactionPaymentStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SumberKas" AS ENUM ('PENJUALAN', 'UANG_MUKA_PIUTANG', 'PEMBAYARAN_PIUTANG');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'KASIR',
    "pinOwnerHash" TEXT,
    "google_sub" TEXT,
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produk" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "barcode" TEXT,
    "nama" TEXT NOT NULL,
    "kategori" TEXT NOT NULL DEFAULT 'Umum',
    "satuan" TEXT NOT NULL DEFAULT 'pcs',
    "hargaBeli" INTEGER NOT NULL DEFAULT 0,
    "hargaJual" INTEGER NOT NULL,
    "stok" INTEGER NOT NULL DEFAULT 0,
    "stokMin" INTEGER NOT NULL DEFAULT 5,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Produk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TipePelanggan" (
    "id" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TipePelanggan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pelanggan" (
    "id" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "telepon" TEXT,
    "alamat" TEXT,
    "limitPiutang" INTEGER NOT NULL DEFAULT 500000,
    "catatan" TEXT,
    "status" "StatusPelanggan" NOT NULL DEFAULT 'ACTIVE',
    "tipeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pelanggan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaksi" (
    "id" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "pelangganId" TEXT,
    "metodeBayar" "MetodeBayar" NOT NULL,
    "paymentStatus" "TransactionPaymentStatus" NOT NULL DEFAULT 'PAID',
    "paidAt" TIMESTAMP(3),
    "subtotal" INTEGER NOT NULL,
    "diskon" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "bayar" INTEGER NOT NULL DEFAULT 0,
    "kembalian" INTEGER NOT NULL DEFAULT 0,
    "catatan" TEXT,
    "clientRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaksi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransaksiItem" (
    "id" TEXT NOT NULL,
    "transaksiId" TEXT NOT NULL,
    "produkId" TEXT NOT NULL,
    "namaProduk" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "harga" INTEGER NOT NULL,
    "subtotal" INTEGER NOT NULL,

    CONSTRAINT "TransaksiItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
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

-- CreateTable
CREATE TABLE "Piutang" (
    "id" TEXT NOT NULL,
    "kodeBon" TEXT NOT NULL,
    "pelangganId" TEXT NOT NULL,
    "transaksiId" TEXT,
    "total" INTEGER NOT NULL,
    "terbayar" INTEGER NOT NULL DEFAULT 0,
    "sisa" INTEGER NOT NULL,
    "status" "StatusPiutang" NOT NULL DEFAULT 'BELUM_LUNAS',
    "jatuhTempo" TIMESTAMP(3),
    "catatan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Piutang_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PiutangItem" (
    "id" TEXT NOT NULL,
    "piutangId" TEXT NOT NULL,
    "produkId" TEXT,
    "namaItem" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "harga" INTEGER NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "terbayar" INTEGER NOT NULL DEFAULT 0,
    "lunas" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PiutangItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PembayaranPiutang" (
    "id" TEXT NOT NULL,
    "piutangId" TEXT NOT NULL,
    "nomorPembayaran" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "jumlah" INTEGER NOT NULL,
    "metode" "MetodeBayar" NOT NULL DEFAULT 'TUNAI',
    "nomorReferensi" TEXT,
    "catatan" TEXT,
    "diterimaOlehId" TEXT NOT NULL,
    "dibayarPada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PembayaranPiutang_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promo" (
    "id" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "tipe" TEXT NOT NULL DEFAULT 'NOMINAL',
    "nilai" INTEGER NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Promo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PengaturanToko" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "namaToko" TEXT NOT NULL DEFAULT 'Toko Kasirku',
    "alamat" TEXT NOT NULL DEFAULT 'Jl. Merdeka No. 1',
    "telepon" TEXT NOT NULL DEFAULT '08123456789',
    "strukFooter" TEXT NOT NULL DEFAULT 'Terima kasih telah berbelanja!',
    "qrisEnabled" BOOLEAN NOT NULL DEFAULT false,
    "qrisImageKey" TEXT,
    "qrisMerchantName" TEXT,
    "qrisInstruction" TEXT NOT NULL DEFAULT 'Scan QRIS menggunakan aplikasi pembayaran Anda.',
    "qrisMaxFileSizeMb" INTEGER NOT NULL DEFAULT 2,
    "cashEnabled" BOOLEAN NOT NULL DEFAULT true,
    "kasbonEnabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PengaturanToko_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "aksi" TEXT NOT NULL,
    "entitas" TEXT NOT NULL,
    "entitasId" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Urutan" (
    "nama" TEXT NOT NULL,
    "nilai" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Urutan_pkey" PRIMARY KEY ("nama")
);

-- CreateTable
CREATE TABLE "MutasiKas" (
    "id" TEXT NOT NULL,
    "metode" "MetodeBayar" NOT NULL,
    "jumlah" INTEGER NOT NULL,
    "sumber" "SumberKas" NOT NULL,
    "referensiId" TEXT NOT NULL,
    "keterangan" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MutasiKas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_google_sub_key" ON "User"("google_sub");

-- CreateIndex
CREATE INDEX "password_reset_tokens_token_hash_idx" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Produk_sku_key" ON "Produk"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "Produk_barcode_key" ON "Produk"("barcode");

-- CreateIndex
CREATE UNIQUE INDEX "TipePelanggan_nama_key" ON "TipePelanggan"("nama");

-- CreateIndex
CREATE UNIQUE INDEX "Pelanggan_kode_key" ON "Pelanggan"("kode");

-- CreateIndex
CREATE INDEX "Pelanggan_nama_idx" ON "Pelanggan"("nama");

-- CreateIndex
CREATE INDEX "Pelanggan_telepon_idx" ON "Pelanggan"("telepon");

-- CreateIndex
CREATE INDEX "Pelanggan_tipeId_idx" ON "Pelanggan"("tipeId");

-- CreateIndex
CREATE INDEX "Pelanggan_status_idx" ON "Pelanggan"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Transaksi_kode_key" ON "Transaksi"("kode");

-- CreateIndex
CREATE UNIQUE INDEX "Transaksi_clientRef_key" ON "Transaksi"("clientRef");

-- CreateIndex
CREATE INDEX "TransaksiItem_transaksiId_idx" ON "TransaksiItem"("transaksiId");

-- CreateIndex
CREATE INDEX "TransaksiItem_produkId_idx" ON "TransaksiItem"("produkId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_paymentReference_key" ON "Payment"("paymentReference");

-- CreateIndex
CREATE INDEX "Payment_transactionId_idx" ON "Payment"("transactionId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- CreateIndex
CREATE INDEX "Payment_createdAt_idx" ON "Payment"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Piutang_kodeBon_key" ON "Piutang"("kodeBon");

-- CreateIndex
CREATE UNIQUE INDEX "Piutang_transaksiId_key" ON "Piutang"("transaksiId");

-- CreateIndex
CREATE INDEX "Piutang_pelangganId_idx" ON "Piutang"("pelangganId");

-- CreateIndex
CREATE INDEX "Piutang_status_idx" ON "Piutang"("status");

-- CreateIndex
CREATE INDEX "Piutang_createdAt_idx" ON "Piutang"("createdAt");

-- CreateIndex
CREATE INDEX "Piutang_jatuhTempo_idx" ON "Piutang"("jatuhTempo");

-- CreateIndex
CREATE INDEX "PiutangItem_piutangId_idx" ON "PiutangItem"("piutangId");

-- CreateIndex
CREATE INDEX "PiutangItem_produkId_idx" ON "PiutangItem"("produkId");

-- CreateIndex
CREATE UNIQUE INDEX "PembayaranPiutang_nomorPembayaran_key" ON "PembayaranPiutang"("nomorPembayaran");

-- CreateIndex
CREATE UNIQUE INDEX "PembayaranPiutang_idempotencyKey_key" ON "PembayaranPiutang"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PembayaranPiutang_piutangId_idx" ON "PembayaranPiutang"("piutangId");

-- CreateIndex
CREATE INDEX "PembayaranPiutang_diterimaOlehId_idx" ON "PembayaranPiutang"("diterimaOlehId");

-- CreateIndex
CREATE INDEX "PembayaranPiutang_dibayarPada_idx" ON "PembayaranPiutang"("dibayarPada");

-- CreateIndex
CREATE UNIQUE INDEX "Promo_kode_key" ON "Promo"("kode");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_entitas_entitasId_idx" ON "AuditLog"("entitas", "entitasId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "MutasiKas_metode_idx" ON "MutasiKas"("metode");

-- CreateIndex
CREATE INDEX "MutasiKas_sumber_idx" ON "MutasiKas"("sumber");

-- CreateIndex
CREATE INDEX "MutasiKas_createdAt_idx" ON "MutasiKas"("createdAt");

-- CreateIndex
CREATE INDEX "MutasiKas_referensiId_idx" ON "MutasiKas"("referensiId");

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pelanggan" ADD CONSTRAINT "Pelanggan_tipeId_fkey" FOREIGN KEY ("tipeId") REFERENCES "TipePelanggan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaksi" ADD CONSTRAINT "Transaksi_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaksi" ADD CONSTRAINT "Transaksi_pelangganId_fkey" FOREIGN KEY ("pelangganId") REFERENCES "Pelanggan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransaksiItem" ADD CONSTRAINT "TransaksiItem_transaksiId_fkey" FOREIGN KEY ("transaksiId") REFERENCES "Transaksi"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransaksiItem" ADD CONSTRAINT "TransaksiItem_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaksi"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_verifiedBy_fkey" FOREIGN KEY ("verifiedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Piutang" ADD CONSTRAINT "Piutang_pelangganId_fkey" FOREIGN KEY ("pelangganId") REFERENCES "Pelanggan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Piutang" ADD CONSTRAINT "Piutang_transaksiId_fkey" FOREIGN KEY ("transaksiId") REFERENCES "Transaksi"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PiutangItem" ADD CONSTRAINT "PiutangItem_piutangId_fkey" FOREIGN KEY ("piutangId") REFERENCES "Piutang"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PiutangItem" ADD CONSTRAINT "PiutangItem_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PembayaranPiutang" ADD CONSTRAINT "PembayaranPiutang_piutangId_fkey" FOREIGN KEY ("piutangId") REFERENCES "Piutang"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PembayaranPiutang" ADD CONSTRAINT "PembayaranPiutang_diterimaOlehId_fkey" FOREIGN KEY ("diterimaOlehId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MutasiKas" ADD CONSTRAINT "MutasiKas_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

