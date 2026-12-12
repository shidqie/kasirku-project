import type { Prisma } from "@prisma/client";
import type { Tx } from "./tx.js";

export const catatAudit = (
  tx: Tx,
  p: {
    userId?: string;
    aksi: string;
    entitas: string;
    entitasId?: string;
    detail?: Prisma.InputJsonValue;
  }
) => tx.auditLog.create({ data: p });
