import { FastifyReply, FastifyRequest } from "fastify";
import { ForbiddenError } from "../shared/errors.js";

export function authorize(requiredPermissions: string[]) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    const user = request.user;
    if (!user) {
      throw new ForbiddenError("Pengguna tidak terautentikasi");
    }
    if (user.role === "OWNER" || user.permissions.includes("*")) {
      return;
    }
    const hasAll = requiredPermissions.every((perm) =>
      user.permissions.includes(perm)
    );
    if (!hasAll) {
      throw new ForbiddenError("Izin tidak mencukupi");
    }
  };
}
