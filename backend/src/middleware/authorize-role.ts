import { FastifyReply, FastifyRequest } from "fastify";
import { ForbiddenError } from "../shared/errors.js";

/** Batasi route hanya untuk peran tertentu (mis. ADMIN saja). */
export function authorizeRole(...roles: Array<"OWNER" | "ADMIN" | "KASIR">) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    if (!request.user || !roles.includes(request.user.role)) {
      throw new ForbiddenError("Anda tidak memiliki akses ke halaman ini");
    }
  };
}
