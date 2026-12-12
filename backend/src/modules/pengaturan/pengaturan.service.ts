import { prisma } from "../../shared/db.js";
import {
  getPresignedObjectUrl,
  isObjectStorageConfigured,
} from "../../shared/storage.js";

/**
 * Service domain Pengaturan.
 *
 * Helper di sini dipakai lintas modul (QRIS, Payments, Transaksi), jadi
 * tidak boleh tinggal di file routes. Routes hanya menangani HTTP.
 */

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
