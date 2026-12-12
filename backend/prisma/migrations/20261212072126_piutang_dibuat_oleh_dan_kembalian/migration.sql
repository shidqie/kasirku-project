-- AlterTable
ALTER TABLE "PembayaranPiutang" ADD COLUMN     "kembalian" INTEGER,
ADD COLUMN     "uangDiterima" INTEGER;

-- AlterTable
ALTER TABLE "Piutang" ADD COLUMN     "diambilOleh" TEXT,
ADD COLUMN     "dibuatOlehId" TEXT;

-- CreateIndex
CREATE INDEX "Piutang_dibuatOlehId_idx" ON "Piutang"("dibuatOlehId");

-- AddForeignKey
ALTER TABLE "Piutang" ADD CONSTRAINT "Piutang_dibuatOlehId_fkey" FOREIGN KEY ("dibuatOlehId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
