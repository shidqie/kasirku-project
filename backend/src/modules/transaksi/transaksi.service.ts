import { Prisma, Transaksi } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { catatAudit } from "../../shared/audit.js";
import { emitTransaksiUpdated } from "../../shared/events.js";
import { cekStatusProvider } from "../../shared/qris-provider.js";
import { awalHari, akhirHari } from "../../shared/tanggal.js";
import { toCsv } from "../../shared/csv.js";
import { buildSimplePrintableHtml } from "../../shared/pdf.js";
import type { ListTransaksiQuery } from "./transaksi.schema.js";

/* -------------------------------------------------------------------------- */
/* Helper                                                                     */
/* -------------------------------------------------------------------------- */

const STATUS_MAP: Record<string, Transaksi["paymentStatus"]> = {
  BERHASIL: "PAID",
  PENDING: "PENDING",
  DIBATALKAN: "CANCELLED",
  REFUND: "REFUND",
};

const QRIS_ACTIVE: Prisma.EnumPaymentStatusFilter = {
  in: ["PENDING", "WAITING_VERIFICATION"],
};

function emit(t: Pick<Transaksi, "id" | "kode" | "paymentStatus" | "metodeBayar" | "total" | "perluVerifikasi">) {
  emitTransaksiUpdated({
    id: t.id,
    kode: t.kode,
    status: t.paymentStatus,
    metode: t.metodeBayar,
    totalBayar: t.total,
    perluVerifikasi: t.perluVerifikasi,
  });
}

function buildWhere(query: ListTransaksiQuery): Prisma.TransaksiWhereInput {
  const where: Prisma.TransaksiWhereInput = {};

  if (query.status !== "ALL") where.paymentStatus = STATUS_MAP[query.status];
  if (query.metode !== "ALL") where.metodeBayar = query.metode;
  if (query.kasirId) where.userId = query.kasirId;
  if (query.perluVerifikasi !== undefined) where.perluVerifikasi = query.perluVerifikasi;

  if (query.dari || query.sampai) {
    where.createdAt = {};
    if (query.dari) where.createdAt.gte = awalHari(query.dari);
    if (query.sampai) where.createdAt.lte = akhirHari(query.sampai);
  }

  const q = query.q?.trim();
  if (q) {
    where.OR = [
      { kode: { contains: q, mode: "insensitive" } },
      { pelanggan: { nama: { contains: q, mode: "insensitive" } } },
      { items: { some: { namaProduk: { contains: q, mode: "insensitive" } } } },
      {
        payments: {
          some: {
            OR: [
              { paymentReference: { contains: q, mode: "insensitive" } },
              { referensiProvider: { contains: q, mode: "insensitive" } },
              { nomorReferensi: { contains: q, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
  }

  return where;
}

const listInclude = {
  pelanggan: { select: { id: true, nama: true } },
  user: { select: { id: true, nama: true } },
  items: true,
  payments: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.TransaksiInclude;

/* -------------------------------------------------------------------------- */
/* Query                                                                      */
/* -------------------------------------------------------------------------- */

export async function getRingkasan() {
  const [paid, qris, pending] = await Promise.all([
    prisma.transaksi.aggregate({
      where: { paymentStatus: "PAID" },
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.transaksi.aggregate({
      where: { paymentStatus: "PAID", metodeBayar: "QRIS" },
      _sum: { total: true },
    }),
    prisma.transaksi.count({ where: { paymentStatus: "PENDING" } }),
  ]);

  return {
    totalPenjualan: paid._sum.total ?? 0,
    jumlahTransaksi: paid._count._all,
    totalQris: qris._sum.total ?? 0,
    menungguPembayaran: pending,
  };
}

export async function listTransaksi(query: ListTransaksiQuery) {
  const where = buildWhere(query);
  const skip = (query.page - 1) * query.limit;
  const orderBy = { [query.sort]: query.order } as Prisma.TransaksiOrderByWithRelationInput;

  const [data, total, ringkasan] = await Promise.all([
    prisma.transaksi.findMany({ where, include: listInclude, orderBy, skip, take: query.limit }),
    prisma.transaksi.count({ where }),
    getRingkasan(),
  ]);

  return {
    data,
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
    ringkasan,
  };
}

export async function getTransaksiDetail(id: string) {
  const transaksi = await prisma.transaksi.findUnique({
    where: { id },
    include: {
      pelanggan: { select: { id: true, nama: true, telepon: true } },
      user: { select: { id: true, nama: true } },
      items: { include: { produk: { select: { id: true, nama: true, sku: true } } } },
      payments: { orderBy: { createdAt: "desc" } },
      piutang: true,
    },
  });
  if (!transaksi) throw new NotFoundError("Transaksi tidak ditemukan.");
  return transaksi;
}

/* -------------------------------------------------------------------------- */
/* Aksi QRIS dinamis                                                          */
/* -------------------------------------------------------------------------- */

function referenceDinamis() {
  return `QRISD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export async function buatQrisUlang(id: string, userId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const transaksi = await tx.transaksi.findUnique({
      where: { id },
      include: { payments: true },
    });
    if (!transaksi) throw new NotFoundError("Transaksi tidak ditemukan.");
    if (transaksi.metodeBayar !== "QRIS") {
      throw new AppError("Transaksi ini bukan metode QRIS.", 400, "INVALID_METHOD");
    }
    if (transaksi.paymentStatus !== "PENDING") {
      throw new AppError(
        "QRIS baru hanya bisa dibuat untuk transaksi yang masih menunggu pembayaran.",
        400,
        "INVALID_STATUS"
      );
    }

    // Percobaan lama yang masih aktif ditandai EXPIRED.
    await tx.payment.updateMany({
      where: { transactionId: id, status: QRIS_ACTIVE },
      data: { status: "EXPIRED" },
    });

    const referensiProvider = referenceDinamis();
    const payment = await tx.payment.create({
      data: {
        paymentReference: referensiProvider,
        referensiProvider,
        transactionId: id,
        amount: transaksi.total,
        method: "QRIS",
        qrisType: "STATIC",
        jenis: "DINAMIS",
        status: "PENDING",
        kedaluwarsaPada: new Date(Date.now() + 15 * 60_000),
      },
    });

    await catatAudit(tx, {
      userId,
      aksi: "QRIS_DINAMIS_DIBUAT_ULANG",
      entitas: "Payment",
      entitasId: payment.id,
      detail: { paymentId: payment.id, transactionId: id, amount: payment.amount },
    });

    return { payment, transaksi };
  });

  emit(result.transaksi);
  return result.payment;
}

/**
 * Cek status QRIS ke provider (bila terpasang) dan tandai kedaluwarsa lokal.
 * Tanpa provider, hanya menandai EXPIRED bila melewati batas waktu.
 */
export async function cekStatusQris(id: string) {
  const transaksi = await prisma.transaksi.findUnique({
    where: { id },
    include: { payments: { orderBy: { createdAt: "desc" } } },
  });
  if (!transaksi) throw new NotFoundError("Transaksi tidak ditemukan.");

  const active = transaksi.payments.find((p) => p.status === "PENDING");
  if (active) {
    const provider = await cekStatusProvider(active.referensiProvider ?? active.paymentReference);
    if (provider && provider.status !== "PENDING") {
      // Pemrosesan hasil provider dilakukan lewat modul payments (idempoten).
      const { settleQrisResult } = await import("../payments/payments.service.js");
      await settleQrisResult({
        referensiProvider: active.referensiProvider ?? active.paymentReference,
        nominal: provider.nominal ?? active.amount,
        status: provider.status,
        nomorReferensi: provider.nomorReferensi,
        issuer: provider.issuer,
        namaPembayar: provider.namaPembayar,
        dibayarPada: provider.dibayarPada,
        payloadMentah: provider.payloadMentah,
      });
    } else if (active.kedaluwarsaPada && active.kedaluwarsaPada.getTime() < Date.now()) {
      await prisma.payment.update({
        where: { id: active.id },
        data: { status: "EXPIRED" },
      });
    }
  }

  const detail = await getTransaksiDetail(id);
  emit(detail);
  return detail;
}

/* -------------------------------------------------------------------------- */
/* Batal & Refund                                                             */
/* -------------------------------------------------------------------------- */

export async function batalTransaksi(
  id: string,
  userId: string,
  input: { alasan: string; idempotencyKey?: string }
) {
  const result = await prisma.$transaction(async (tx) => {
    const transaksi = await tx.transaksi.findUnique({ where: { id } });
    if (!transaksi) throw new NotFoundError("Transaksi tidak ditemukan.");

    if (transaksi.paymentStatus === "PAID") {
      throw new AppError(
        "Transaksi yang sudah berhasil tidak bisa dibatalkan. Gunakan refund.",
        400,
        "USE_REFUND"
      );
    }
    if (transaksi.paymentStatus === "REFUND") {
      throw new AppError("Transaksi sudah di-refund.", 400, "INVALID_STATUS");
    }
    if (transaksi.paymentStatus === "CANCELLED") {
      return transaksi; // idempoten
    }

    await tx.payment.updateMany({
      where: { transactionId: id, status: QRIS_ACTIVE },
      data: { status: "CANCELLED" },
    });

    const updated = await tx.transaksi.update({
      where: { id },
      data: { paymentStatus: "CANCELLED", alasanBatal: input.alasan },
    });

    await catatAudit(tx, {
      userId,
      aksi: "TRANSAKSI_DIBATALKAN",
      entitas: "Transaksi",
      entitasId: id,
      detail: { alasan: input.alasan, idempotencyKey: input.idempotencyKey },
    });

    return updated;
  });

  emit(result);
  return result;
}

export async function refundTransaksi(
  id: string,
  userId: string,
  input: { alasan: string; idempotencyKey?: string }
) {
  const result = await prisma.$transaction(async (tx) => {
    const transaksi = await tx.transaksi.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!transaksi) throw new NotFoundError("Transaksi tidak ditemukan.");

    if (transaksi.paymentStatus === "REFUND") return transaksi; // idempoten
    if (transaksi.paymentStatus !== "PAID") {
      throw new AppError(
        "Hanya transaksi berhasil yang dapat di-refund.",
        400,
        "INVALID_STATUS"
      );
    }

    // Kembalikan stok persis sekali (transisi PAID -> REFUND atomik via updateMany).
    const claimed = await tx.transaksi.updateMany({
      where: { id, paymentStatus: "PAID" },
      data: { paymentStatus: "REFUND", alasanBatal: input.alasan },
    });
    if (claimed.count === 0) {
      throw new AppError("Transaksi sudah berubah status.", 409, "CONFLICT");
    }

    for (const item of transaksi.items) {
      await tx.produk.update({
        where: { id: item.produkId },
        data: { stok: { increment: item.qty } },
      });
    }

    await tx.payment.updateMany({
      where: { transactionId: id, status: "SUCCESS" },
      data: { status: "REFUNDED" },
    });

    await catatAudit(tx, {
      userId,
      aksi: "TRANSAKSI_REFUND",
      entitas: "Transaksi",
      entitasId: id,
      detail: { alasan: input.alasan, idempotencyKey: input.idempotencyKey, total: transaksi.total },
    });

    const updated = await tx.transaksi.findUnique({ where: { id } });
    return updated ?? transaksi;
  });

  emit(result);
  return result;
}

/* -------------------------------------------------------------------------- */
/* Export                                                                     */
/* -------------------------------------------------------------------------- */

export async function exportTransaksi(
  query: ListTransaksiQuery,
  format: "csv" | "pdf"
) {
  const where = buildWhere(query);
  const rows = await prisma.transaksi.findMany({
    where,
    include: { pelanggan: true, user: { select: { nama: true } }, payments: true },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  const headers = [
    "Kode",
    "Tanggal",
    "Pelanggan",
    "Kasir",
    "Metode",
    "Status",
    "Total",
    "Referensi QRIS",
  ];

  const body = rows.map((t) => [
    t.kode,
    t.createdAt.toISOString(),
    t.pelanggan?.nama ?? "Umum",
    t.user.nama,
    t.metodeBayar,
    t.paymentStatus,
    t.total,
    t.payments.map((p) => p.referensiProvider ?? p.paymentReference).join(" | "),
  ]);

  if (format === "csv") {
    return { kind: "csv" as const, content: toCsv(headers, body) };
  }

  const head = `<tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>`;
  const bodyHtml = body
    .map(
      (r) =>
        `<tr>${r
          .map((c) => `<td>${String(c).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td>`)
          .join("")}</tr>`
    )
    .join("");
  const html = buildSimplePrintableHtml(
    "Laporan Transaksi",
    `<table><thead>${head}</thead><tbody>${bodyHtml}</tbody></table>`
  );
  return { kind: "pdf" as const, content: html };
}
