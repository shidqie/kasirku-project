import { FastifyReply, FastifyRequest } from "fastify";
import { ForbiddenError } from "../shared/errors.js";
import { hasAnyPermission, hasAllPermissions } from "../shared/permissions.js";

/**
 * Guard izin granular. Dipakai di route:
 *   { preHandler: [requirePermissions("produk.update")] }
 * Autentikasi dijalankan oleh hook `authenticate` level modul.
 */
export function authorize(requiredPermissions: string[]) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    const user = request.user;
    if (!user) {
      throw new ForbiddenError("Pengguna tidak terautentikasi");
    }
    if (!hasAllPermissions(user.permissions, requiredPermissions)) {
      throw new ForbiddenError("Izin tidak mencukupi");
    }
  };
}

/** Alias deklaratif sesuai pola guard/decorator yang diminta. */
export function requirePermissions(...permissions: string[]) {
  return authorize(permissions);
}

/** Guard izin: cukup salah satu permission yang terpenuhi. */
export function requireAnyPermission(...permissions: string[]) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    const user = request.user;
    if (!user) {
      throw new ForbiddenError("Pengguna tidak terautentikasi");
    }
    if (!hasAnyPermission(user.permissions, permissions)) {
      throw new ForbiddenError("Izin tidak mencukupi");
    }
  };
}

/** Cek izin di dalam handler (mis. field sensitif pada PATCH produk). */
export function assertPermission(request: FastifyRequest, permission: string) {
  if (!request.user) {
    throw new ForbiddenError("Pengguna tidak terautentikasi");
  }
  if (!hasAllPermissions(request.user.permissions, [permission])) {
    throw new ForbiddenError("Izin tidak mencukupi");
  }
}
