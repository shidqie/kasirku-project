import { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../../shared/db.js";
import { ForbiddenError, UnauthorizedError } from "../../shared/errors.js";

/**
 * Middleware khusus /api/owner/*.
 * Hanya menerima token owner yang diterbitkan oleh /api/owner/login.
 */
export async function authenticateOwner(
  request: FastifyRequest,
  _reply: FastifyReply
) {
  try {
    await request.jwtVerify();
  } catch {
    throw new UnauthorizedError("Sesi owner tidak valid atau telah berakhir");
  }

  const user = request.user;
  if (!user || user.role !== "OWNER" || user.scope !== "owner-piutang") {
    throw new ForbiddenError("Akses ini khusus untuk owner");
  }

  if (typeof user.tokenVersion === "number") {
    const current = await prisma.user.findUnique({
      where: { id: user.id },
      select: { aktif: true, tokenVersion: true, status: true },
    });
    if (
      !current ||
      !current.aktif ||
      current.status !== "ACTIVE" ||
      current.tokenVersion !== user.tokenVersion
    ) {
      throw new UnauthorizedError("Sesi owner telah dicabut, silakan masuk kembali");
    }
  }
}
