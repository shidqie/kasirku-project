// Letakkan di backend/src/shared/phone.ts
// Satu sumber aturan nomor HP untuk semua modul backend.
// Harus sama dengan frontend/src/features/pelanggan/schemas.ts

/** Format baku tersimpan: +62 8xx (9–12 digit setelah +62) */
export const TELEPON_REGEX = /^\+628\d{8,11}$/;

/** 0812…, 812…, 62812…, +62812… -> +62812… */
export function normalizeTelepon(raw: string): string {
  const v = raw.replace(/[\s\-().]/g, "");
  if (!v) return "";
  if (v.startsWith("+62")) return "+62" + v.slice(3).replace(/^0+/, "");
  if (v.startsWith("62")) return "+62" + v.slice(2).replace(/^0+/, "");
  if (v.startsWith("0")) return "+62" + v.slice(1);
  if (v.startsWith("8")) return "+62" + v;
  return v;
}

/** Untuk pencarian: 0812… juga mencocokkan +62812… dan sebaliknya (data lama masih 08…) */
export function teleponVariants(search: string): string[] {
  const digits = search.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return [];
  const norm = normalizeTelepon(digits);
  const local = norm.startsWith("+62") ? "0" + norm.slice(3) : digits;
  return Array.from(new Set([digits, norm, local].filter(Boolean)));
}