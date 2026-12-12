import { kodeTanggal } from "./tanggal.js";
import type { Tx } from "./tx.js";

export const pad = (n: number, w = 4) => String(n).padStart(w, "0");

/** Nomor urut atomik. Harus dipanggil di dalam prisma.$transaction. */
export async function nomorBerikutnya(tx: Tx, nama: string): Promise<number> {
  const r = await tx.urutan.upsert({
    where: { nama },
    create: { nama, nilai: 1 },
    update: { nilai: { increment: 1 } },
  });
  return r.nilai;
}

/** Contoh: BYR-20261209-0001 (urutan reset tiap hari) */
export async function nomorHarian(tx: Tx, prefix: string): Promise<string> {
  const t = kodeTanggal();
  return `${prefix}-${t}-${pad(await nomorBerikutnya(tx, `${prefix}-${t}`))}`;
}
