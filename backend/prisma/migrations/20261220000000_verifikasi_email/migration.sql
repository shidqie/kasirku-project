-- Verifikasi email pendaftaran dengan kode 6 digit
ALTER TABLE "User"
  ADD COLUMN "email_verified_at" TIMESTAMP(3);

-- Akun yang sudah ada sebelum fitur ini dianggap emailnya sudah terverifikasi,
-- supaya pengguna lama tidak tiba-tiba kehilangan akses.
UPDATE "User"
  SET "email_verified_at" = "createdAt"
  WHERE "email_verified_at" IS NULL;

CREATE TABLE "email_verification_tokens" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_verification_tokens_user_id_key"
  ON "email_verification_tokens"("user_id");

ALTER TABLE "email_verification_tokens"
  ADD CONSTRAINT "email_verification_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
