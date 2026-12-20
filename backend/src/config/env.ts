import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

// Resolve paths relative to this file (src/config or dist/config), not
// process.cwd(), so the backend always loads the same files.
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(moduleDir, "../..");
const baseEnvPath = path.join(backendRoot, ".env");
const localEnvPath = path.join(backendRoot, ".env.local");

// Satu sumber konfigurasi backend: backend/.env, lalu override lokal opsional.
dotenv.config({ path: baseEnvPath });
if (existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath, override: true });
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://kasirku:kasirku@localhost:5432/kasirku?schema=public"),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  JWT_SECRET: z
    .string()
    .min(16)
    .default("kasirku-dev-jwt-secret-minimal-32-chars"),
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:5173,https://www.tokogagan.biz.id"),
  QRIS_HMAC_SECRET: z.string().min(8).default("kasirku-dev-qris-hmac-secret"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  APP_URL: z.string().url().default("http://localhost:5173"),
  RESEND_API_KEY: z.string().optional(),
  // EMAIL_FROM diutamakan; MAIL_FROM dipertahankan untuk deployment lama.
  EMAIL_FROM: z.string().optional(),
  MAIL_FROM: z.string().default("Kasirku <noreply@tokogagan.biz.id>"),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_ENDPOINT_URL_S3: z.string().optional(),
  AWS_REGION: z.string().optional(),
  NEON_REALTIME_URL: z.string().optional(),
  NEON_REALTIME_SECRET: z.string().optional(),

  // Halaman piutang owner diakses lewat link rahasia ?k=<slug>.
  OWNER_PIUTANG_SLUG: z
    .string()
    .min(24, "OWNER_PIUTANG_SLUG minimal 24 karakter")
    .default("kasirku-owner-piutang-dev-slug-2026"),
  // Masa berlaku token owner (1-2 jam).
  OWNER_TOKEN_TTL: z.string().default("2h"),
  OWNER_PIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OWNER_PIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
});

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);

if (env.NODE_ENV !== "production" && !env.GOOGLE_CLIENT_ID) {
  console.warn(
    "[env] GOOGLE_CLIENT_ID belum diset. Login Google akan ditolak sampai variabel ini diisi di backend/.env."
  );
}
