-- Status akun + verifikasi oleh admin
CREATE TYPE "StatusAkun" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED');

ALTER TABLE "User"
  ADD COLUMN "status" "StatusAkun" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "verified_by" TEXT,
  ADD COLUMN "verified_at" TIMESTAMP(3),
  ADD COLUMN "rejection_reason" TEXT;

-- Akun yang sudah ada sebelum fitur ini dianggap sudah aktif,
-- supaya tidak ada pengguna lama yang tiba-tiba terkunci.
UPDATE "User" SET "status" = 'ACTIVE';

CREATE INDEX "User_status_idx" ON "User"("status");

-- Notifikasi in-app
CREATE TABLE "notifications" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "related_user_id" TEXT,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notifications_user_id_is_read_created_at_idx"
  ON "notifications"("user_id", "is_read", "created_at");

ALTER TABLE "User"
  ADD CONSTRAINT "User_verified_by_fkey"
  FOREIGN KEY ("verified_by") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_related_user_id_fkey"
  FOREIGN KEY ("related_user_id") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
