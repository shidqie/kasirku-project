-- Index untuk filter dan urutan pada daftar transaksi.
CREATE INDEX "Transaksi_createdAt_idx" ON "Transaksi"("createdAt");
CREATE INDEX "Transaksi_paymentStatus_createdAt_idx" ON "Transaksi"("paymentStatus", "createdAt");
CREATE INDEX "Transaksi_metodeBayar_createdAt_idx" ON "Transaksi"("metodeBayar", "createdAt");
CREATE INDEX "Transaksi_userId_createdAt_idx" ON "Transaksi"("userId", "createdAt");
CREATE INDEX "Transaksi_pelangganId_createdAt_idx" ON "Transaksi"("pelangganId", "createdAt");
