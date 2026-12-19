import type { Prisma, TipePergerakanStok } from "@prisma/client";

export interface PergerakanStokInput {
  produkId: string;
  tipe: TipePergerakanStok;
  jumlah: number;
  referensiId?: string | null;
  keterangan?: string | null;
  createdAt?: Date;
}

export async function catatPergerakanStok(
  tx: Prisma.TransactionClient,
  rows: readonly PergerakanStokInput[]
) {
  const data = rows
    .filter((row) => row.jumlah !== 0)
    .map((row) => ({
      produkId: row.produkId,
      tipe: row.tipe,
      jumlah: row.jumlah,
      referensiId: row.referensiId ?? null,
      keterangan: row.keterangan ?? null,
      ...(row.createdAt ? { createdAt: row.createdAt } : {}),
    }));
  if (data.length === 0) return;
  await tx.pergerakanStok.createMany({ data });
}
