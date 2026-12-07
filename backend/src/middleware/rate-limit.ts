import rateLimit from "@fastify/rate-limit";
import { FastifyInstance } from "fastify";
import { AppError } from "../shared/errors.js";

export async function registerRateLimit(app: FastifyInstance) {
  await app.register(rateLimit, {
    max: 200,
    timeWindow: "1 minute",
  });
}

const emailBuckets = new Map<string, { count: number; resetAt: number }>();

export function enforceEmailRateLimit(
  email: string,
  max = 5,
  windowMs = 15 * 60 * 1000
) {
  const key = email.toLowerCase().trim();
  const now = Date.now();
  const existing = emailBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    emailBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (existing.count >= max) {
    throw new AppError(
      "Terlalu banyak permintaan. Coba lagi dalam 15 menit.",
      429,
      "RATE_LIMIT_EXCEEDED"
    );
  }

  existing.count += 1;
}
