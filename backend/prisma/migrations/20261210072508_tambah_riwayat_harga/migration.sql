-- CreateTable
CREATE TABLE "RiwayatHarga" (
    "id" TEXT NOT NULL,
    "produkId" TEXT,
    "namaProduk" TEXT NOT NULL,
    "hargaJualLama" INTEGER NOT NULL,
    "hargaJualBaru" INTEGER NOT NULL,
    "hargaBeliLama" INTEGER,
    "hargaBeliBaru" INTEGER,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiwayatHarga_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RiwayatHarga_produkId_idx" ON "RiwayatHarga"("produkId");

-- CreateIndex
CREATE INDEX "RiwayatHarga_createdAt_idx" ON "RiwayatHarga"("createdAt");

-- AddForeignKey
ALTER TABLE "RiwayatHarga" ADD CONSTRAINT "RiwayatHarga_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiwayatHarga" ADD CONSTRAINT "RiwayatHarga_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
