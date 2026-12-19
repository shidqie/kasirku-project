import { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../shared/db.js";
import { UnauthorizedError } from "../shared/errors.js";
import { permissionsForRole } from "../shared/permissions.js";

export interface JwtUserPayload {
  id: string;
  email: string;
  nama: string;
  role: "OWNER" | "ADMIN" | "KASIR";
  permissions: string[];
  tokenVersion?: number;
  /** Penanda token khusus halaman owner, mis. "owner-piutang". */
  scope?: string;
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: JwtUserPayload;
    user: JwtUserPayload;
  }
}

export async function authenticate(request: FastifyRequest, _reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    throw new UnauthorizedError("Sesi tidak valid atau telah berakhir");
  }

  // Validasi sesi selalu ke database: status akun, tokenVersion, dan izin
  // diambil dari peran terbaru (satu sumber: shared/permissions.ts).
  if (typeof request.user.tokenVersion !== "number") {
    throw new UnauthorizedError("Sesi tidak valid, silakan masuk kembali");
  }
  const current = await prisma.user.findUnique({
    where: { id: request.user.id },
    select: {
      id: true,
      email: true,
      nama: true,
      role: true,
      aktif: true,
      tokenVersion: true,
      status: true,
    },
  });
  if (
    !current ||
    !current.aktif ||
    current.status !== "ACTIVE" ||
    current.tokenVersion !== request.user.tokenVersion
  ) {
    throw new UnauthorizedError(
      "Sesi tidak aktif atau telah dicabut, silakan masuk kembali"
    );
  }

  request.user = {
    ...request.user,
    id: current.id,
    email: current.email,
    nama: current.nama,
    role: current.role,
    permissions: permissionsForRole(current.role),
  };
}
