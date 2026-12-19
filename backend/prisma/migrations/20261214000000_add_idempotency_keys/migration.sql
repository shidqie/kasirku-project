-- Create idempotency_keys table
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_body TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (key, user_id)
);

-- Create index for faster lookup by user_id
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user_id ON idempotency_keys(user_id);

-- Add occurred_at and client_id columns to transaksi table
-- These columns are added for offline-first sync support
-- Note: client_id is the client device identifier, not the Prisma User relation
ALTER TABLE "Transaksi" ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ;
ALTER TABLE "Transaksi" ADD COLUMN IF NOT EXISTS client_id TEXT;

-- Backfill existing records: set occurred_at to created_at where occurred_at is null
UPDATE "Transaksi" SET occurred_at = "createdAt" WHERE occurred_at IS NULL;
