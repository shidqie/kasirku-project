ALTER TABLE "Pelanggan" ADD COLUMN IF NOT EXISTS "kode" TEXT;

WITH urut AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY "createdAt", id) AS n
  FROM "Pelanggan"
  WHERE "kode" IS NULL
)
UPDATE "Pelanggan" p
SET "kode" = 'PLG-' || LPAD(urut.n::text, 4, '0')
FROM urut
WHERE p.id = urut.id;

ALTER TABLE "Pelanggan" ALTER COLUMN "kode" SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "Pelanggan_kode_key" ON "Pelanggan"("kode");
