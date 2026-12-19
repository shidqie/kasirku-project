import { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import { AppError } from "../../shared/errors.js";
import {
  getPresignedObjectUrl,
  getStorageClient,
  isObjectStorageConfigured,
  uploadObject,
} from "../../shared/storage.js";

const uploadSchema = z.object({
  filename: z.string().min(1),
  contentType: z.string().default("application/octet-stream"),
  base64: z.string().min(1),
});

export async function storageRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.post("/upload", { preHandler: [requirePermissions(PERMISSIONS.pengaturanUpdate)] }, async (request, reply) => {
    if (!isObjectStorageConfigured()) {
      throw new AppError("Object Storage belum dikonfigurasi", 503, "STORAGE_NOT_CONFIGURED");
    }
    const body = uploadSchema.parse(request.body);
    const cleanName = body.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `bukti/${Date.now()}-${cleanName}`;
    const buffer = Buffer.from(body.base64, "base64");
    const result = await uploadObject(key, buffer, body.contentType);
    return reply.status(201).send({ ok: true, data: result });
  });

  app.get("/url", { preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)] }, async (request, reply) => {
    const { key } = z.object({ key: z.string().min(1) }).parse(request.query);
    const url = await getPresignedObjectUrl(key, 3600);
    return reply.send({ ok: true, data: { key, url } });
  });

  app.get("/list", { preHandler: [requirePermissions(PERMISSIONS.pengaturanRead)] }, async (request, reply) => {
    const { prefix } = (request.query as { prefix?: string }) ?? {};
    const files = getStorageClient();
    const list = await files.list({ prefix });
    return reply.send({ ok: true, data: list });
  });
}
