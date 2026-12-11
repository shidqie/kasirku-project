/*
  Warnings:

  - You are about to drop the column `tipeId` on the `Pelanggan` table. All the data in the column will be lost.
  - You are about to drop the `TipePelanggan` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "Pelanggan" DROP CONSTRAINT "Pelanggan_tipeId_fkey";

-- DropIndex
DROP INDEX "Pelanggan_tipeId_idx";

-- AlterTable
ALTER TABLE "Pelanggan" DROP COLUMN "tipeId";

-- DropTable
DROP TABLE "TipePelanggan";
