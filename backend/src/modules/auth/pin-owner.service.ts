import bcrypt from "bcryptjs";
import { prisma } from "../../shared/db.js";

export async function verifyOwnerPin(pin: string): Promise<boolean> {
  const owners = await prisma.user.findMany({
    where: { role: "OWNER", aktif: true, pinOwnerHash: { not: null } },
    select: { pinOwnerHash: true },
  });

  for (const owner of owners) {
    if (owner.pinOwnerHash && (await bcrypt.compare(pin, owner.pinOwnerHash))) {
      return true;
    }
  }
  return false;
}
