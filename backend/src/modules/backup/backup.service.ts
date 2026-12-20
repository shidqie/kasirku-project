import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Role } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { catatAudit } from "../../shared/audit.js";
import { AppError } from "../../shared/errors.js";

export const BACKUP_FORMAT_VERSION = "1.0.0";
export const BACKUP_APP_VERSION = "1.0.0";
export const BACKUP_STORE_ID = "default";
export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const BACKUP_SCOPES = [
  "all",
  "produk_harga",
  "kategori_satuan",
  "stok",
  "pelanggan",
  "piutang",
  "pembayaran_piutang",
  "transaksi",
  "supplier",
  "promo_pengaturan",
] as const;

export type BackupScope = (typeof BACKUP_SCOPES)[number];

export type BackupTableName =
  | "pengguna"
  | "produk"
  | "produkSatuan"
  | "riwayatHarga"
  | "pergerakanStok"
  | "pelanggan"
  | "pelangganAnggota"
  | "piutang"
  | "piutangItem"
  | "pembayaranPiutang"
  | "transaksi"
  | "transaksiItem"
  | "supplier"
  | "supplierKategori"
  | "supplierHari"
  | "promo"
  | "pengaturanToko";

/** Daftar kunci sensitif yang tidak pernah boleh masuk file backup. */
const FORBIDDEN_KEYS = new Set([
  "password",
  "passwordHash",
  "pinOwnerHash",
  "tokenVersion",
  "googleSub",
  "jwtSecret",
  "JWT_SECRET",
  "databaseUrl",
  "DATABASE_URL",
  "apiKey",
  "API_KEY",
  "payloadMentah",
]);

export interface BackupPayload {
  formatVersion: string;
  appVersion: string;
  backupId: string;
  storeId: string;
  namaToko: string;
  exportedAt: string;
  exportedAtWib: string;
  scopes: BackupScope[];
  counts: Partial<Record<BackupTableName, number>>;
  totalRecords: number;
  checksum: string;
  data: Partial<Record<BackupTableName, Record<string, unknown>[]>>;
}

export interface RestoreValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  meta: {
    formatVersion: string;
    appVersion: string;
    backupId: string;
    storeId: string;
    namaToko: string;
    exportedAtWib: string;
    scopes: string[];
    checksumValid: boolean;
  } | null;
  preview: Array<{
    table: BackupTableName;
    incoming: number;
    existing: number;
    conflicts: number;
    toCreate: number;
  }>;
  totalIncoming: number;
  totalConflicts: number;
  totalToCreate: number;
  isTargetEmpty: boolean;
}

const REFERENCE_TABLES = new Set<BackupTableName>(["pengguna", "pengaturanToko"]);

/** Tabel referensi aman: hanya ID & nama, tanpa password/token/sesi. */
const PENGGUNA_SELECT = {
  id: true,
  nama: true,
  username: true,
  email: true,
  role: true,
  aktif: true,
} as const;

const SCOPE_TABLES: Record<Exclude<BackupScope, "all">, BackupTableName[]> = {
  produk_harga: ["produk", "produkSatuan", "riwayatHarga"],
  kategori_satuan: ["produkSatuan"],
  stok: ["pergerakanStok"],
  pelanggan: ["pelanggan", "pelangganAnggota"],
  piutang: ["piutang", "piutangItem"],
  pembayaran_piutang: ["pembayaranPiutang"],
  transaksi: ["transaksi", "transaksiItem"],
  supplier: ["supplier", "supplierKategori", "supplierHari"],
  promo_pengaturan: ["promo", "pengaturanToko"],
};

const ALL_TABLES_ORDERED: BackupTableName[] = [
  "pengguna",
  "pengaturanToko",
  "supplier",
  "supplierKategori",
  "supplierHari",
  "produk",
  "produkSatuan",
  "riwayatHarga",
  "pergerakanStok",
  "pelanggan",
  "pelangganAnggota",
  "transaksi",
  "transaksiItem",
  "piutang",
  "piutangItem",
  "pembayaranPiutang",
  "promo",
];

function resolveTables(scopes: BackupScope[]): BackupTableName[] {
  if (!scopes.length || scopes.includes("all")) {
    return [...ALL_TABLES_ORDERED];
  }
  const wanted = new Set<BackupTableName>(["pengguna"]);
  for (const s of scopes) {
    if (s === "all") continue;
    for (const t of SCOPE_TABLES[s] ?? []) wanted.add(t);
  }
  return ALL_TABLES_ORDERED.filter((t) => wanted.has(t));
}

function formatWib(date: Date): string {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "long",
      timeStyle: "medium",
    }).format(date) + " WIB"
  );
}

/** Hitung SHA-256 deterministik atas isi `data`. */
export function computeBackupChecksum(data: unknown): string {
  const canonical = JSON.stringify(data);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Cek rekursif apakah JSON backup mengandung field rahasia. */
export function findForbiddenKey(value: unknown, depth = 0): string | null {
  if (depth > 8 || value === null || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findForbiddenKey(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) return k;
    const hit = findForbiddenKey(v, depth + 1);
    if (hit) return hit;
  }
  return null;
}

const BATCH_SIZE = 500;

async function fetchTableBatched(table: BackupTableName): Promise<Record<string, unknown>[]> {
  // "pengguna" dipetakan ke model Prisma `user` dengan kolom aman saja.
  if (table === "pengguna") {
    return (await prisma.user.findMany({
      select: PENGGUNA_SELECT,
      orderBy: { id: "asc" },
    })) as unknown as Record<string, unknown>[];
  }
  const model = (prisma as unknown as Record<string, { findMany: (args: unknown) => Promise<Record<string, unknown>[]> }>)[table];
  if (!model) return [];
  const rows: Record<string, unknown>[] = [];
  let skip = 0;
  // Pagination bertahap supaya memori serverless tetap terkendali.
  while (true) {
    const chunk = await model.findMany({
      take: BATCH_SIZE,
      skip,
      orderBy: { id: "asc" },
    });
    if (!chunk.length) break;
    rows.push(...chunk);
    if (chunk.length < BATCH_SIZE) break;
    skip += BATCH_SIZE;
  }
  return rows;
}

export async function getBackupMeta() {
  const [
    toko,
    produkCount,
    produkSatuanCount,
    riwayatHargaCount,
    pergerakanStokCount,
    pelangganCount,
    pelangganAnggotaCount,
    piutangCount,
    piutangItemCount,
    pembayaranPiutangCount,
    transaksiCount,
    transaksiItemCount,
    supplierCount,
    promoCount,
    lastBackup,
    riwayatLogs,
  ] = await Promise.all([
    prisma.pengaturanToko.findFirst({ select: { id: true, namaToko: true } }),
    prisma.produk.count(),
    prisma.produkSatuan.count(),
    prisma.riwayatHarga.count(),
    prisma.pergerakanStok.count(),
    prisma.pelanggan.count(),
    prisma.pelangganAnggota.count(),
    prisma.piutang.count(),
    prisma.piutangItem.count(),
    prisma.pembayaranPiutang.count(),
    prisma.transaksi.count(),
    prisma.transaksiItem.count(),
    prisma.supplier.count(),
    prisma.promo.count(),
    prisma.auditLog.findFirst({
      where: { entitas: "Backup", aksi: "BACKUP_CREATED" },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { nama: true } } },
    }),
    prisma.auditLog.findMany({
      where: { entitas: "Backup", aksi: { in: ["BACKUP_CREATED", "BACKUP_RESTORED", "BACKUP_RESTORE_FAILED"] } },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: { user: { select: { nama: true } } },
    }),
  ]);

  return {
    storeId: toko?.id ?? BACKUP_STORE_ID,
    namaToko: toko?.namaToko ?? "Toko Kasirku",
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: BACKUP_APP_VERSION,
    counts: {
      produk: produkCount,
      produkSatuan: produkSatuanCount,
      riwayatHarga: riwayatHargaCount,
      pergerakanStok: pergerakanStokCount,
      pelanggan: pelangganCount,
      pelangganAnggota: pelangganAnggotaCount,
      piutang: piutangCount,
      piutangItem: piutangItemCount,
      pembayaranPiutang: pembayaranPiutangCount,
      transaksi: transaksiCount,
      transaksiItem: transaksiItemCount,
      supplier: supplierCount,
      promo: promoCount,
    },
    lastBackup: lastBackup
      ? {
          id: lastBackup.id,
          createdAt: lastBackup.createdAt,
          createdBy: lastBackup.user?.nama ?? "Pengguna",
          detail: lastBackup.detail,
        }
      : null,
    riwayat: riwayatLogs.map((l) => ({
      id: l.id,
      aksi: l.aksi,
      createdAt: l.createdAt,
      createdBy: l.user?.nama ?? "Pengguna",
      detail: l.detail,
    })),
  };
}

export async function generateBackupJson(
  userId: string,
  scopes: BackupScope[]
): Promise<{ fileName: string; payload: BackupPayload; byteSize: number }> {
  const tables = resolveTables(scopes);
  const toko = await prisma.pengaturanToko.findFirst({
    select: { id: true, namaToko: true },
  });

  const data: Partial<Record<BackupTableName, Record<string, unknown>[]>> = {};
  const counts: Partial<Record<BackupTableName, number>> = {};
  let totalRecords = 0;

  for (const table of tables) {
    const rows = await fetchTableBatched(table);
    data[table] = rows;
    counts[table] = rows.length;
    totalRecords += rows.length;
  }

  const now = new Date();
  const backupId =
    "BK-" +
    now.toISOString().slice(0, 10).replace(/-/g, "") +
    "-" +
    Math.random().toString(36).slice(2, 8).toUpperCase();

  const normalizedData = JSON.parse(JSON.stringify(data)) as Partial<
    Record<BackupTableName, Record<string, unknown>[]>
  >;
  const checksum = computeBackupChecksum(normalizedData);

  const payload: BackupPayload = {
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: BACKUP_APP_VERSION,
    backupId,
    storeId: toko?.id ?? BACKUP_STORE_ID,
    namaToko: toko?.namaToko ?? "Toko Kasirku",
    exportedAt: now.toISOString(),
    exportedAtWib: formatWib(now),
    scopes: scopes.length ? scopes : ["all"],
    counts,
    totalRecords,
    checksum,
    data: normalizedData,
  };

  const jsonStr = JSON.stringify(payload);
  const byteSize = Buffer.byteLength(jsonStr, "utf8");
  const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const fileName = `KASIRKU-BACKUP-${stamp}.json`;

  await catatAudit(prisma, {
    userId,
    aksi: "BACKUP_CREATED",
    entitas: "Backup",
    entitasId: backupId,
    detail: {
      fileName,
      scopes: payload.scopes,
      counts,
      totalRecords,
      byteSize,
      checksum: checksum.slice(0, 16),
    },
  });

  return { fileName, payload, byteSize };
}

/** Validasi struktur, versi, checksum, field terlarang, dan konflik ID terhadap DB. */
export async function validateBackupPayload(
  raw: unknown
): Promise<RestoreValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      valid: false,
      errors: ["Format file backup tidak valid (bukan objek JSON)."],
      warnings,
      meta: null,
      preview: [],
      totalIncoming: 0,
      totalConflicts: 0,
      totalToCreate: 0,
      isTargetEmpty: false,
    };
  }

  const forbidden = findForbiddenKey(raw);
  if (forbidden) {
    errors.push(`File backup mengandung field sensitif yang dilarang: "${forbidden}".`);
  }

  const obj = raw as Partial<BackupPayload>;
  if (!obj.formatVersion) {
    errors.push("Versi format backup (formatVersion) tidak ditemukan.");
  } else if (obj.formatVersion !== BACKUP_FORMAT_VERSION) {
    errors.push(
      `Versi format "${obj.formatVersion}" tidak didukung (didukung: ${BACKUP_FORMAT_VERSION}).`
    );
  }

  if (!obj.data || typeof obj.data !== "object" || Array.isArray(obj.data)) {
    errors.push("Isi data backup tidak valid atau kosong.");
  }

  let checksumValid = false;
  if (obj.checksum && obj.data) {
    const computed = computeBackupChecksum(obj.data);
    checksumValid = safeEqualHex(computed, obj.checksum);
    if (!checksumValid) {
      errors.push("Checksum integritas tidak cocok. File backup mungkin rusak atau dimodifikasi.");
    }
  } else {
    errors.push("Checksum integritas tidak ditemukan.");
  }

  const preview: RestoreValidationResult["preview"] = [];
  let totalIncoming = 0;
  let totalConflicts = 0;
  let totalToCreate = 0;
  let isTargetEmpty = true;

  if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    const incomingData = obj.data as Record<string, unknown>;
    const allowedTables = new Set<string>(ALL_TABLES_ORDERED);
    for (const key of Object.keys(incomingData)) {
      if (!allowedTables.has(key)) {
        errors.push(`Tabel "${key}" tidak dikenali dan tidak diizinkan dalam file backup.`);
      }
    }

    for (const table of ALL_TABLES_ORDERED) {
      const list = incomingData[table];
      if (list === undefined) continue;
      if (!Array.isArray(list)) {
        errors.push(`Isi tabel ${table} harus berupa array.`);
        continue;
      }

      const incomingIds: string[] = [];
      let rowInvalid = 0;
      for (const r of list) {
        if (!r || typeof r !== "object" || Array.isArray(r)) {
          rowInvalid += 1;
          continue;
        }
        const id = (r as { id?: unknown }).id;
        if (typeof id !== "string" || id.trim().length === 0) rowInvalid += 1;
        else incomingIds.push(id);
      }
      if (rowInvalid > 0) {
        errors.push(`Tabel ${table} memiliki ${rowInvalid} baris tanpa objek/ID yang valid.`);
      }

      const uniqueIncoming = new Set(incomingIds);
      if (uniqueIncoming.size !== incomingIds.length) {
        errors.push(`Ditemukan ID duplikat pada tabel ${table} di dalam file backup.`);
      }

      const existing =
        table === "pengguna"
          ? await prisma.user.count()
          : await (prisma as unknown as Record<string, { count: (args?: unknown) => Promise<number> }>)[table]?.count() ?? 0;
      if (existing > 0 && !REFERENCE_TABLES.has(table)) isTargetEmpty = false;

      const conflicts =
        table === "pengguna"
          ? await prisma.user.count({ where: { id: { in: Array.from(uniqueIncoming) } } })
          : uniqueIncoming.size > 0
            ? (await (prisma as unknown as Record<string, { count: (args?: unknown) => Promise<number> }>)[table]?.count({
                where: { id: { in: Array.from(uniqueIncoming) } },
              })) ?? 0
            : 0;
      const toCreate = Math.max(0, uniqueIncoming.size - conflicts);

      preview.push({
        table,
        incoming: list.length,
        existing,
        conflicts,
        toCreate,
      });
      totalIncoming += list.length;
      totalConflicts += conflicts;
      totalToCreate += toCreate;
    }
  }

  // Pastikan backup berasal dari toko yang sama saat database target sudah punya identitas toko.
  if (typeof obj.storeId === "string" && obj.storeId && !errors.length) {
    const toko = await prisma.pengaturanToko.findFirst({ select: { id: true } });
    if (toko && toko.id !== obj.storeId) {
      errors.push("Backup berasal dari toko/lingkungan lain dan tidak dapat dipulihkan ke toko ini.");
    }
  }

  // Kecocokan jumlah record dengan metadata (indikasi file terpotong/dimodifikasi).
  if (obj.counts && typeof obj.counts === "object" && obj.data && typeof obj.data === "object") {
    const incomingData = obj.data as Record<string, unknown>;
    for (const [table, expected] of Object.entries(obj.counts)) {
      if (typeof expected !== "number") continue;
      const actual = Array.isArray(incomingData[table]) ? incomingData[table].length : 0;
      if (actual !== expected) {
        warnings.push(`Jumlah record ${table} di file (${actual}) berbeda dari metadata (${expected}).`);
      }
    }
  }

  if (totalIncoming === 0 && errors.length === 0) {
    errors.push("File backup tidak memiliki data untuk dipulihkan.");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    meta: {
      formatVersion: String(obj.formatVersion ?? "-"),
      appVersion: String(obj.appVersion ?? "-"),
      backupId: String(obj.backupId ?? "-"),
      storeId: String(obj.storeId ?? "-"),
      namaToko: String(obj.namaToko ?? "-"),
      exportedAtWib: String(obj.exportedAtWib ?? obj.exportedAt ?? "-"),
      scopes: Array.isArray(obj.scopes) ? obj.scopes.map(String) : [],
      checksumValid,
    },
    preview,
    totalIncoming,
    totalConflicts,
    totalToCreate,
    isTargetEmpty,
  };
}

export type RestoreMode = "simulate" | "merge" | "empty";

/** Pulihkan data dari payload JSON backup dengan transaksi database penuh. */
export async function executeRestoreFromPayload(
  raw: unknown,
  userId: string,
  mode: RestoreMode,
  confirm: boolean
) {
  const validation = await validateBackupPayload(raw);
  if (!validation.valid) {
    throw new AppError(validation.errors[0] || "File backup tidak valid.", 400);
  }

  if (mode === "simulate") {
    return {
      mode: "simulate",
      simulated: true,
      validation,
      restored: {},
      message: "Simulasi selesai. Tidak ada data yang ditulis ke database.",
    };
  }

  if (!confirm) {
    throw new AppError("Konfirmasi eksplisit diperlukan sebelum menjalankan restore.", 400);
  }

  if (mode === "empty" && !validation.isTargetEmpty) {
    throw new AppError(
      "Mode 'Pulihkan ke database kosong' ditolak karena database saat ini sudah berisi data produksi.",
      409
    );
  }

  const payload = raw as BackupPayload;
  const restored: Partial<Record<BackupTableName, number>> = {};

  // Simpan cadangan kondisi saat ini sebelum menulis apa pun ke database.
  const safety = await generateBackupJson(userId, ["all"]);

  try {
    await prisma.$transaction(
      async (tx) => {
        // 1) Siapkan referensi pengguna aman agar FK transaksi/piutang tetap valid.
        const penggunaRows = Array.isArray(payload.data.pengguna) ? payload.data.pengguna : [];
        let restoredPengguna = 0;
        for (const row of penggunaRows) {
          if (!row || typeof row !== "object") continue;
          const id = typeof row.id === "string" ? row.id : "";
          if (!id) continue;
          const existing = await tx.user.findUnique({ where: { id }, select: { id: true } });
          if (existing) continue;
          const nama = typeof row.nama === "string" && row.nama.trim() ? row.nama : "Pengguna Restore";
          const role = ["OWNER", "ADMIN", "KASIR"].includes(String(row.role))
            ? (String(row.role) as Role)
            : Role.KASIR;
          // Akun placeholder dikunci: hash acak non-bcrypt + email tidak dapat dipakai login.
          await tx.user.create({
            data: {
              id,
              nama,
              email: `restored-${id}@invalid.local`,
              username: null,
              passwordHash: `restored-locked-${randomBytes(24).toString("hex")}`,
              role,
              aktif: false,
              status: "REJECTED",
            },
          });
          restoredPengguna += 1;
        }
        if (restoredPengguna > 0 || Array.isArray(payload.data.pengguna)) {
          restored.pengguna = restoredPengguna;
        }

        // 2) Pulihkan tabel bisnis sesuai urutan dependensi FK.
        for (const table of ALL_TABLES_ORDERED) {
          if (table === "pengguna") continue;
          const rows = payload.data[table];
          if (!Array.isArray(rows) || rows.length === 0) continue;
          const model = (tx as unknown as Record<string, {
            upsert: (args: { where: { id: string }; create: Record<string, unknown>; update: Record<string, unknown> }) => Promise<unknown>;
          }>)[table];
          if (!model) continue;

          // Produk varian mereferensikan produk induk di tabel yang sama.
          let ordered = rows;
          if (table === "produk") {
            const ids = new Set(rows.map((r) => String((r as { id?: unknown })?.id ?? "")));
            const siap: Record<string, unknown>[] = [];
            const sisa = [...rows];
            for (let pass = 0; pass < 6 && sisa.length; pass += 1) {
              const next: Record<string, unknown>[] = [];
              for (const r of sisa) {
                const indukId = (r as { indukId?: unknown }).indukId;
                if (typeof indukId !== "string" || !ids.has(indukId) || siap.some((x) => x.id === indukId)) {
                  siap.push(r);
                } else {
                  next.push(r);
                }
              }
              sisa.splice(0, sisa.length, ...next);
            }
            ordered = [...siap, ...sisa];
          }

          let count = 0;
          for (const row of ordered) {
            if (!row || typeof row !== "object") continue;
            const id = (row as { id?: unknown }).id;
            if (typeof id !== "string" || !id) continue;
            const clean = { ...row };
            await model.upsert({
              where: { id },
              create: clean,
              update: mode === "merge" ? {} : clean,
            });
            count += 1;
          }
          restored[table] = count;
        }

        await catatAudit(tx, {
          userId,
          aksi: "BACKUP_RESTORED",
          entitas: "Backup",
          entitasId: payload.backupId,
          detail: {
            mode,
            backupId: payload.backupId,
            restored,
            safetyBackupId: safety.payload.backupId,
            totalRecords: Object.values(restored).reduce((a, b) => a + (b ?? 0), 0),
          },
        });
      },
      { timeout: 25000 }
    );
  } catch (err) {
    // Transaksi sudah di-rollback Prisma; catat kegagalan tanpa membocorkan isi data.
    const message = err instanceof Error ? err.message.slice(0, 300) : "Restore gagal";
    await catatAudit(prisma, {
      userId,
      aksi: "BACKUP_RESTORE_FAILED",
      entitas: "Backup",
      entitasId: payload.backupId,
      detail: { mode, backupId: payload.backupId, error: message },
    }).catch(() => undefined);
    throw new AppError("Restore gagal dan seluruh perubahan database telah dibatalkan.", 500);
  }

  return {
    mode,
    simulated: false,
    validation,
    restored,
    safetyBackup: {
      fileName: safety.fileName,
      byteSize: safety.byteSize,
      payload: safety.payload,
    },
    message:
      "Pemulihan data selesai dan telah dicatat pada audit log. Backup kondisi sebelumnya ikut disertakan.",
  };
}
