-- CreateTable
CREATE TABLE "PelangganAnggota" (
    "id" TEXT NOT NULL,
    "pelangganId" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PelangganAnggota_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PelangganAnggota_pelangganId_idx" ON "PelangganAnggota"("pelangganId");

-- AddForeignKey
ALTER TABLE "PelangganAnggota" ADD CONSTRAINT "PelangganAnggota_pelangganId_fkey" FOREIGN KEY ("pelangganId") REFERENCES "Pelanggan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
