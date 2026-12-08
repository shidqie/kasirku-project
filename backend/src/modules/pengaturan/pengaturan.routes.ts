import { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { prisma } from "../../shared/db.js";
import { ForbiddenError } from "../../shared/errors.js";
import {
  getPresignedObjectUrl,
  isObjectStorageConfigured,
  uploadObject,
  validateImageUpload,
} from "../../shared/storage.js";

const updatePembayaranSchema = z.object({
  qrisEnabled: z.boolean().optional(),
  qrisMerchantName: z.string().max(120).nullable().optional(),
  qrisInstruction: z.string().min(3).max(500).optional(),
  qrisMaxFileSizeMb: z.number().int().min(1).max(10).optional(),
  qrisImageKey: z.string().nullable().optional(),
  cashEnabled: z.boolean().optional(),
  kasbonEnabled: z.boolean().optional(),
});

const uploadQrisImageSchema = z.object({
  filename: z.string().min(1),
  contentType: z.string().min(1),
  base64: z.string().min(1),
});

function assertCanManageSettings(role: string) {
  if (role !== "OWNER" && role !== "ADMIN") {
    throw new ForbiddenError("Hanya Owner atau Admin yang dapat mengubah pengaturan pembayaran.");
  }
}

export async function getOrCreatePengaturanToko() {
  return prisma.pengaturanToko.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
}

export async function formatPembayaranConfig() {
  const cfg = await getOrCreatePengaturanToko();
  let qrisImageUrl: string | null = null;
  if (cfg.qrisImageKey && isObjectStorageConfigured()) {
    try {
      qrisImageUrl = await getPresignedObjectUrl(cfg.qrisImageKey, 3600);
    } catch {
      qrisImageUrl = null;
    }
  }
  return {
    qrisEnabled: cfg.qrisEnabled,
    qrisImageKey: cfg.qrisImageKey,
    qrisImageUrl,
    qrisMerchantName: cfg.qrisMerchantName ?? cfg.namaToko,
    qrisInstruction: cfg.qrisInstruction,
    qrisMaxFileSizeMb: cfg.qrisMaxFileSizeMb,
    qrisConfigured: Boolean(cfg.qrisEnabled && cfg.qrisImageKey),
    cashEnabled: cfg.cashEnabled,
    kasbonEnabled: cfg.kasbonEnabled,
  };
}

export async function pengaturanRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/pembayaran", async (_request, reply) => {
    const data = await formatPembayaranConfig();
    return reply.send({ ok: true, data });
  });

  app.put("/pembayaran", async (request, reply) => {
    assertCanManageSettings(request.user.role);
    const body = updatePembayaranSchema.parse(request.body);

    await getOrCreatePengaturanToko();
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: body,
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user.id,
        aksi: "PAYMENT_SETTINGS_UPDATED",
        entitas: "PengaturanToko",
        entitasId: "default",
        detail: body,
      },
    });

    const data = await formatPembayaranConfig();
    return reply.send({ ok: true, data });
  });

  app.post("/pembayaran/qris-image", async (request, reply) => {
    assertCanManageSettings(request.user.role);
    const body = uploadQrisImageSchema.parse(request.body);
    const { buffer, ext, mime } = validateImageUpload(
      body.filename,
      body.contentType,
      body.base64,
      5
    );

    const key = `settings/qris/store-qris-${Date.now()}.${ext}`;
    const uploaded = await uploadObject(key, buffer, mime);

    await getOrCreatePengaturanToko();
    await prisma.pengaturanToko.update({
      where: { id: "default" },
      data: { qrisImageKey: uploaded.key },
    });

    await prisma.auditLog.create({
      data: {
        userId: request.user.id,
        aksi: "STORE_QRIS_IMAGE_UPLOADED",
        entitas: "PengaturanToko",
        entitasId: "default",
        detail: { key: uploaded.key },
      },
    });

    const data = await formatPembayaranConfig();
    return reply.status(201).send({ ok: true, data });
  });
}
