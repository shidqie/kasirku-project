import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { StatusPiutang } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError, UnauthorizedError } from "../../shared/errors.js";
import { catatAudit } from "../../shared/audit.js";
import {
  batalKasbon,
  computePiutangStatus,
  createKasbon,
  editKasbon,
  isManualKasbonRef,
} from "../piutang/piutang.service.js";
import type { CreateKasbonInput, EditKasbonInput } from "../piutang/piutang.schema.js";
import { OwnerLoginInput } from "./owner.schema.js";

/* ------------------------------------------------------------------------- */
/* PIN & kunci percobaan                                                     */
/* ------------------------------------------------------------------------- */

const BCRYPT_ROUNDS = 10;
const DUMMY_PIN_HASH = bcrypt.hashSync("kasirku-owner-dummy-pin", BCRYPT_ROUNDS);

type AttemptState = {
  count: number;
  windowStart: number;
  lockedUntil: number;
};

const ownerAttempts = new Map<string, AttemptState>();

function lockDurationMs() {
  return env.OWNER_PIN_LOCK_MINUTES * 60 * 1000;
}

function lockMessage(remainingMs: number) {
  const menit = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `Terlalu banyak percobaan PIN. Coba lagi dalam ${menit} menit.`;
}

/** Melempar 429 jika salah satu kunci (IP/akun) sedang terkunci. */
export function assertOwnerNotLocked(keys: string[], now = Date.now()): void {
  for (const key of keys) {
    const state = ownerAttempts.get(key);
    if (!state || state.lockedUntil <= now) continue;
    throw new AppError(
      lockMessage(state.lockedUntil - now),
      429,
      "OWNER_PIN_LOCKED"
    );
  }
}

/**
 * Catat satu percobaan gagal. Mengembalikan true jika batas tercapai dan
 * kunci baru dipasang.
 */
export function recordOwnerFailure(
  keys: string[],
  options: { maxAttempts?: number; windowMs?: number; lockMs?: number } = {},
  now = Date.now()
): boolean {
  const maxAttempts = options.maxAttempts ?? env.OWNER_PIN_MAX_ATTEMPTS;
  const lockMs = options.lockMs ?? lockDurationMs();
  const windowMs = options.windowMs ?? lockMs;

  let locked = false;

  for (const key of keys) {
    let state = ownerAttempts.get(key);
    if (!state || now - state.windowStart > windowMs) {
      state = { count: 0, windowStart: now, lockedUntil: 0 };
    }

    state.count += 1;
    if (state.count >= maxAttempts) {
      state.lockedUntil = now + lockMs;
      state.windowStart = now;
      locked = true;
    }
    ownerAttempts.set(key, state);
  }

  return locked;
}

export function clearOwnerAttempts(keys: string[]): void {
  keys.forEach((key) => ownerAttempts.delete(key));
}

/** Hanya untuk test: bersihkan seluruh state kunci. */
export function resetOwnerAttemptsForTest(): void {
  ownerAttempts.clear();
}

function hashSlug(slug: string): string {
  return crypto.createHash("sha256").update(slug).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  // Samakan panjang agar timingSafeEqual tidak melempar error.
  const len = Math.max(bufA.length, bufB.length, 1);
  const padA = Buffer.alloc(len);
  const padB = Buffer.alloc(len);
  bufA.copy(padA);
  bufB.copy(padB);
  return crypto.timingSafeEqual(padA, padB) && bufA.length === bufB.length;
}

export function ownerSlugMatches(slug: string): boolean {
  return safeEqual(slug, env.OWNER_PIUTANG_SLUG);
}

function attemptKeys(ip: string, slug: string): string[] {
  return [`ip:${ip || "tanpa-ip"}`, `akun:${hashSlug(slug)}`];
}

/**
 * Validasi slug + password akun owner. Akun owner tetap memakai tabel User
 * (role OWNER, passwordHash), bukan sistem login baru.
 */
export async function validateOwnerLogin(input: OwnerLoginInput, ip: string) {
  const keys = attemptKeys(ip, input.slug);

  // Cek kunci sebelum menyentuh database.
  assertOwnerNotLocked(keys);

  if (!ownerSlugMatches(input.slug)) {
    // Tetap jalankan bcrypt agar waktu respons tidak membocorkan valid/tidaknya slug.
    await bcrypt.compare(input.pin, DUMMY_PIN_HASH);
    // Percobaan slug salah dihitung per IP saja.
    const locked = recordOwnerFailure([`ip:${ip || "tanpa-ip"}`]);
    if (locked) {
      assertOwnerNotLocked([`ip:${ip || "tanpa-ip"}`]);
    }
    throw new UnauthorizedError("Password atau link owner tidak valid.");
  }

  const owners = await prisma.user.findMany({
    where: {
      role: "OWNER",
      aktif: true,
      status: "ACTIVE",
    },
    select: {
      id: true,
      email: true,
      nama: true,
      role: true,
      permissions: true,
      tokenVersion: true,
      passwordHash: true,
    },
  });

  let matched: (typeof owners)[number] | null = null;
  for (const owner of owners) {
    const cocok = await bcrypt.compare(input.pin, owner.passwordHash ?? DUMMY_PIN_HASH);
    if (cocok && owner.passwordHash) {
      matched = owner;
      break;
    }
  }

  if (!matched) {
    const locked = recordOwnerFailure(keys);
    if (locked) {
      assertOwnerNotLocked(keys);
    }
    throw new UnauthorizedError("Password atau link owner tidak valid.");
  }

  clearOwnerAttempts(keys);
  return {
    id: matched.id,
    email: matched.email,
    nama: matched.nama,
    role: matched.role,
    permissions: matched.permissions,
    tokenVersion: matched.tokenVersion,
  };
}

/* ------------------------------------------------------------------------- */
/* Data piutang owner                                                        */
/* ------------------------------------------------------------------------- */

export async function listOwnerPiutang() {
  const rows = await prisma.pelanggan.findMany({
    where: {
      piutang: { some: { sisa: { gt: 0 } } },
    },
    select: {
      id: true,
      nama: true,
      telepon: true,
      limitPiutang: true,
      piutang: {
        where: { sisa: { gt: 0 } },
        select: { sisa: true },
      },
    },
    orderBy: { nama: "asc" },
  });

  return rows.map((p) => ({
    id: p.id,
    nama: p.nama,
    telepon: p.telepon,
    limitPiutang: p.limitPiutang,
    totalSisa: p.piutang.reduce((total, bon) => total + bon.sisa, 0),
    jumlahBon: p.piutang.length,
  }));
}

export async function getOwnerPiutangDetail(pelangganId: string) {
  const pelanggan = await prisma.pelanggan.findUnique({
    where: { id: pelangganId },
    select: {
      id: true,
      nama: true,
      telepon: true,
      limitPiutang: true,
      piutang: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          kodeBon: true,
          total: true,
          terbayar: true,
          sisa: true,
          status: true,
          createdAt: true,
          diambilOleh: true,
          catatan: true,
          transaksiId: true,
          dibuatOleh: { select: { nama: true } },
          transaksi: { select: { clientRef: true, user: { select: { nama: true } } } },
          items: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              namaItem: true,
              qty: true,
              satuan: true,
              harga: true,
              subtotal: true,
              terbayar: true,
              lunas: true,
              produk: { select: { satuan: true } },
            },
          },
        },
      },
    },
  });

  if (!pelanggan) {
    throw new NotFoundError("Pelanggan tidak ditemukan");
  }

  const bonIds = pelanggan.piutang.map((bon) => bon.id);
  const logs = bonIds.length
    ? await prisma.auditLog.findMany({
        where: {
          entitas: "Piutang",
          entitasId: { in: bonIds },
          aksi: { in: ["BON_DIBUAT", "BON_DIEDIT", "BON_DIBATALKAN"] },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          entitasId: true,
          aksi: true,
          detail: true,
          createdAt: true,
          user: { select: { nama: true } },
        },
      })
    : [];

  const riwayat = new Map<string, {
    id: string;
    aksi: string;
    detail: unknown;
    createdAt: string;
    oleh: string | null;
  }[]>();
  for (const log of logs) {
    if (!log.entitasId) continue;
    const list = riwayat.get(log.entitasId) ?? [];
    list.push({
      id: log.id,
      aksi: log.aksi,
      detail: log.detail,
      createdAt: log.createdAt.toISOString(),
      oleh: log.user?.nama ?? null,
    });
    riwayat.set(log.entitasId, list);
  }

  return {
    pelanggan: {
      id: pelanggan.id,
      nama: pelanggan.nama,
      telepon: pelanggan.telepon,
      limitPiutang: pelanggan.limitPiutang,
    },
    bon: pelanggan.piutang.map((bon) => {
      // Bon manual (termasuk buatan owner) boleh diedit/dibatalkan dari sini.
      const manual = !bon.transaksiId || isManualKasbonRef(bon.transaksi?.clientRef);
      return {
        id: bon.id,
        kodeBon: bon.kodeBon,
        tanggal: bon.createdAt.toISOString(),
        total: bon.total,
        terbayar: bon.terbayar,
        sisa: bon.sisa,
        status: bon.status,
        diambilOleh: bon.diambilOleh,
        // Bon dari checkout kasir tidak punya dibuatOleh, jadi pakai kasir transaksinya.
        kasir: bon.dibuatOleh?.nama ?? bon.transaksi?.user?.nama ?? null,
        catatan: bon.catatan,
        manual,
        bisaEdit: manual && bon.terbayar === 0 && bon.status === "BELUM_LUNAS",
        items: bon.items.map((item) => ({
          id: item.id,
          nama: item.namaItem,
          qty: item.qty,
          satuan: item.satuan ?? item.produk?.satuan ?? "pcs",
          harga: item.harga,
          subtotal: item.subtotal,
          terbayar: item.terbayar,
          lunas: item.lunas,
        })),
        riwayat: riwayat.get(bon.id) ?? [],
      };
    }),
  };
}

/** Semua bon kasbon lintas pelanggan untuk tab Riwayat Kasbon di halaman owner. */
export async function listOwnerRiwayatKasbon() {
  const bons = await prisma.piutang.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      kodeBon: true,
      total: true,
      terbayar: true,
      sisa: true,
      status: true,
      createdAt: true,
      diambilOleh: true,
      catatan: true,
      transaksiId: true,
      pelanggan: { select: { id: true, nama: true } },
      dibuatOleh: { select: { nama: true } },
      transaksi: { select: { clientRef: true, user: { select: { nama: true } } } },
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          namaItem: true,
          qty: true,
          satuan: true,
          harga: true,
          subtotal: true,
          terbayar: true,
          lunas: true,
          produk: { select: { satuan: true } },
        },
      },
    },
  });

  const bonIds = bons.map((bon) => bon.id);
  const logs = bonIds.length
    ? await prisma.auditLog.findMany({
        where: {
          entitas: "Piutang",
          entitasId: { in: bonIds },
          aksi: { in: ["BON_DIBUAT", "BON_DIEDIT", "BON_DIBATALKAN"] },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          entitasId: true,
          aksi: true,
          detail: true,
          createdAt: true,
          user: { select: { nama: true } },
        },
      })
    : [];

  const riwayat = new Map<string, {
    id: string;
    aksi: string;
    detail: unknown;
    createdAt: string;
    oleh: string | null;
  }[]>();
  for (const log of logs) {
    if (!log.entitasId) continue;
    const list = riwayat.get(log.entitasId) ?? [];
    list.push({
      id: log.id,
      aksi: log.aksi,
      detail: log.detail,
      createdAt: log.createdAt.toISOString(),
      oleh: log.user?.nama ?? null,
    });
    riwayat.set(log.entitasId, list);
  }

  return bons.map((bon) => {
    const manual = !bon.transaksiId || isManualKasbonRef(bon.transaksi?.clientRef);
    return {
      id: bon.id,
      kodeBon: bon.kodeBon,
      pelangganId: bon.pelanggan.id,
      pelangganNama: bon.pelanggan.nama,
      tanggal: bon.createdAt.toISOString(),
      total: bon.total,
      terbayar: bon.terbayar,
      sisa: bon.sisa,
      status: bon.status,
      diambilOleh: bon.diambilOleh,
      kasir: bon.dibuatOleh?.nama ?? bon.transaksi?.user?.nama ?? null,
      catatan: bon.catatan,
      manual,
      bisaEdit: manual && bon.terbayar === 0 && bon.status === "BELUM_LUNAS",
      items: bon.items.map((item) => ({
        id: item.id,
        nama: item.namaItem,
        qty: item.qty,
        satuan: item.satuan ?? item.produk?.satuan ?? "pcs",
        harga: item.harga,
        subtotal: item.subtotal,
        terbayar: item.terbayar,
        lunas: item.lunas,
      })),
      riwayat: riwayat.get(bon.id) ?? [],
    };
  });
}

export async function listOwnerPelanggan() {
  return prisma.pelanggan.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, nama: true, telepon: true },
    orderBy: { nama: "asc" },
  });
}

/** Kasbon baru dari halaman owner memakai alur pembuatan yang sama dengan kasir. */
export async function createOwnerKasbon(input: CreateKasbonInput, ownerId: string) {
  return createKasbon(input, ownerId);
}

/** Edit bon manual dari owner; riwayat perubahan dicatat oleh editKasbon. */
export async function editOwnerKasbon(
  bonId: string,
  input: EditKasbonInput,
  ownerId: string
) {
  return editKasbon(bonId, input, ownerId);
}

/** Hapus lunak: status bon menjadi DIBATALKAN dan stok item katalog dikembalikan. */
export async function batalOwnerKasbon(
  bonId: string,
  ownerId: string,
  alasan?: string
) {
  return batalKasbon(bonId, ownerId, alasan);
}

/** Ringkasan bon dihitung ulang dari subtotal item, bukan dari nilai client. */
export function ringkasBon(
  items: { subtotal: number }[],
  terbayar: number
): { total: number; sisa: number; status: StatusPiutang } {
  const total = items.reduce((acc, item) => acc + item.subtotal, 0);
  return {
    total,
    sisa: Math.max(0, total - terbayar),
    status: computePiutangStatus(total, terbayar),
  };
}

export async function updateOwnerItemHarga(
  itemId: string,
  harga: number,
  ownerId: string
) {
  return prisma.$transaction(async (tx) => {
    const awal = await tx.piutangItem.findUnique({
      where: { id: itemId },
      select: { piutangId: true },
    });
    if (!awal) throw new NotFoundError("Item kasbon tidak ditemukan");

    // Kunci bon agar perubahan harga dan pembayaran paralel tidak saling menimpa.
    await tx.$queryRaw`SELECT "id" FROM "Piutang" WHERE "id" = ${awal.piutangId} FOR UPDATE`;

    const item = await tx.piutangItem.findUnique({
      where: { id: itemId },
      include: {
        piutang: {
          select: { id: true, kodeBon: true, total: true, terbayar: true, sisa: true },
        },
      },
    });
    if (!item) throw new NotFoundError("Item kasbon tidak ditemukan");

    const subtotalBaru = item.qty * harga;

    await tx.piutangItem.update({
      where: { id: item.id },
      data: { harga, subtotal: subtotalBaru },
    });

    const semuaItem = await tx.piutangItem.findMany({
      where: { piutangId: item.piutangId },
      select: { subtotal: true },
    });
    const ringkasan = ringkasBon(semuaItem, item.piutang.terbayar);

    const bon = await tx.piutang.update({
      where: { id: item.piutangId },
      data: {
        total: ringkasan.total,
        sisa: ringkasan.sisa,
        status: ringkasan.status,
      },
    });

    await catatAudit(tx, {
      userId: ownerId,
      aksi: "UBAH_HARGA_PIUTANG",
      entitas: "PiutangItem",
      entitasId: item.id,
      detail: {
        kodeBon: item.piutang.kodeBon,
        namaItem: item.namaItem,
        qty: item.qty,
        hargaLama: item.harga,
        hargaBaru: harga,
        subtotalLama: item.subtotal,
        subtotalBaru,
        totalLama: item.piutang.total,
        totalBaru: ringkasan.total,
        sisaLama: item.piutang.sisa,
        sisaBaru: ringkasan.sisa,
      },
    });

    return {
      item: {
        id: item.id,
        nama: item.namaItem,
        qty: item.qty,
        harga,
        subtotal: subtotalBaru,
      },
      bon: {
        id: bon.id,
        kodeBon: bon.kodeBon,
        total: bon.total,
        terbayar: bon.terbayar,
        sisa: bon.sisa,
        status: bon.status,
      },
    };
  });
}
