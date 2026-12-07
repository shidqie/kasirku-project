import { FastifyReply, FastifyRequest } from "fastify";
import { ForbiddenError } from "../shared/errors.js";
import { verifyOwnerPin } from "../modules/auth/pin-owner.service.js";

export async function requireOwnerPin(request: FastifyRequest, _reply: FastifyReply) {
  const pin = request.headers["x-owner-pin"];
  if (typeof pin !== "string" || pin.trim().length < 4) {
    throw new ForbiddenError("PIN Owner diperlukan untuk aksi sensitif ini");
  }
  const valid = await verifyOwnerPin(pin);
  if (!valid) {
    throw new ForbiddenError("PIN Owner tidak valid");
  }
}
