import type { MetodeBayar, SumberKas } from "@prisma/client";
import { prisma } from "./db.js";
import type { Tx } from "./tx.js";

export const catatKas = (
  tx: Tx,
  p: {
    metode: MetodeBayar;
    jumlah: number;
    sumber: SumberKas;
    referensiId: string;
    keterangan?: string;
    userId?: string;
  }
) => tx.mutasiKas.create({ data: p });

export async function saldoKas() {
  const rows = await prisma.mutasiKas.groupBy({ by: ["metode"], _sum: { jumlah: true } });
  return Object.fromEntries(rows.map((r) => [r.metode, r._sum.jumlah ?? 0]));
}
