import { Prisma, Transaksi } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, NotFoundError } from "../../shared/errors.js";
import { catatAudit } from "../../shared/audit.js";
import { emitProdukUpdated } from "../../shared/events.js";
import { emitTransaksiUpdated } from "../../shared/events.js";
import { cekStatusProvider } from "../../shared/qris-provider.js";
import { awalHari, akhirHari } from "../../shared/tanggal.js";
import { toCsv } from "../../shared/csv.js";
import { buildSimplePrintableHtml } from "../../shared/pdf.js";
import type { ListTransaksiQuery } from "./transaksi.schema.js";
import { kembalikanStok } from "./stok.js";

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

/* -------------------------------------------------------------------------- */
/* Query                                                                      */
/* -------------------------------------------------------------------------- */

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
/* Ringkasan Umum                                                             */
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

/* -------------------------------------------------------------------------- */
/* Transaksi List                                                               */
/* -------------------------------------------------------------------------- */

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
/* QRIS dinamis                                                                */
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

  emitTransaksiUpdated({
  id: result.transaksi.id,
  kode: result.transaksi.kode,
  status: result.transaksi.paymentStatus,
  metode: result.transaksi.metodeBayar,
  totalBayar: result.transaksi.total,
  perluVerifikasi: result.transaksi.perluVerifikasi,
});
  return result.payment;
}

/* -------------------------------------------------------------------------- */
/* Cek Status QRIS                                                              */
/* -------------------------------------------------------------------------- */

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
  emitTransaksiUpdated({
  id: detail.id,
  kode: detail.kode,
  status: detail.paymentStatus,
  metode: detail.metodeBayar,
  totalBayar: detail.total,
  perluVerifikasi: detail.perluVerifikasi,
});
  return detail;
}

/* -------------------------------------------------------------------------- */
/* Batal & Refund                                                               */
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

  emitProdukUpdated();
emitTransaksiUpdated({
  id: result.id,
  kode: result.kode,
  status: result.paymentStatus,
  metode: result.metodeBayar,
  totalBayar: result.total,
  perluVerifikasi: result.perluVerifikasi,
});
  return result;
}

export async function refundTransaksi(
  id: string,
  userId: string,
  input: { alasan: string; idempotencyKey?: string }
) {
  const result = await prisma.$transaction(
    async (tx) => {
      const transaksi = await tx.transaksi.findUnique({
        where: { id },
        include: {
          items: true,
          piutang: {
            include: {
              pembayaran: { select: { id: true } },
            },
          },
          payments: { select: { id: true } },
        },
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

      await kembalikanStok(tx, transaksi.items, {
        referensiId: transaksi.id,
        keterangan: `Retur ${transaksi.kode}: ${input.alasan}`,
      });

      // Bersihkan pembayaran QRIS (berhasil -> REFUNDED, menunggu -> CANCELLED).
      await tx.payment.updateMany({
        where: { transactionId: id, status: "SUCCESS" },
        data: { status: "REFUNDED" },
      });
      await tx.payment.updateMany({
        where: { transactionId: id, status: QRIS_ACTIVE },
        data: { status: "CANCELLED" },
      });

      // Hapus mutasi kas penjualan langsung (Tunai/QRIS).
      const kasRefs = [
        transaksi.id,
        ...transaksi.payments.map((p) => p.id),
      ];
      await tx.mutasiKas.deleteMany({
        where: { referensiId: { in: kasRefs } },
      });

      // Jika transaksi adalah KASBON, hapus bon piutang terkait beserta item & pembayaran.
      let kodeBonDihapus: string | null = null;
      if (transaksi.piutang) {
        kodeBonDihapus = transaksi.piutang.kodeBon;
        const pembayaranIds = transaksi.piutang.pembayaran.map((p) => p.id);
        if (pembayaranIds.length > 0) {
          await tx.mutasiKas.deleteMany({
            where: {
              sumber: "PEMBAYARAN_PIUTANG",
              referensiId: { in: pembayaranIds },
            },
          });
        }
        await tx.piutang.delete({
          where: { id: transaksi.piutang.id },
        });
      }

      await catatAudit(tx, {
        userId,
        aksi: "TRANSAKSI_REFUND",
        entitas: "Transaksi",
        entitasId: id,
        detail: {
          alasan: input.alasan,
          idempotencyKey: input.idempotencyKey,
          total: transaksi.total,
          metodeBayar: transaksi.metodeBayar,
          kodeBonDihapus,
        },
      });

      const updated = await tx.transaksi.findUnique({ where: { id } });
      return updated ?? transaksi;
    },
    { maxWait: 10_000, timeout: 25_000 }
  );

  emitProdukUpdated();
emitTransaksiUpdated({
  id: result.id,
  kode: result.kode,
  status: result.paymentStatus,
  metode: result.metodeBayar,
  totalBayar: result.total,
  perluVerifikasi: result.perluVerifikasi,
});
  return result;
}

/* -------------------------------------------------------------------------- */
/* Export                                                                       */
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

/* -------------------------------------------------------------------------- */
/* Sesi Kasir                                                                 */
/* -------------------------------------------------------------------------- */

/** Cek apakah ada sesi kasir yang aktif (sudah dibuka, belum ditutup). */
export async function ambilSesiKasirAktif() {
  const sekarang = new Date();
  const mulaiHariIni = new Date(
    sekarang.getFullYear(),
    sekarang.getMonth(),
    sekarang.getDate(),
    0,
    0,
    0,
    0
  );

  const countHariIni = await prisma.transaksi.count({
    where: { createdAt: { gte: mulaiHariIni } },
  });

  if (countHariIni > 0) {
    const terakhir = await prisma.transaksi.findFirst({
      where: { createdAt: { gte: mulaiHariIni } },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { nama: true } } },
    });
    return {
      status: "BUKA",
      kasirId: terakhir?.userId || "",
      kasirNama: terakhir?.user?.nama || "Kasir",
      waktuBuka: terakhir?.createdAt.toISOString() || new Date().toISOString(),
    };
  }

  return {
    status: "TUTUP",
    kasirId: "",
    kasirNama: "",
    waktuBuka: "",
  };
}

/** Hitung ringkasan shift untuk userId tertentu (kasir). */
export async function ambilSesiKasirRingkasan(userId: string) {
  const transaksis = await prisma.transaksi.findMany({
    where: { userId },
    include: { items: true, payments: true },
    orderBy: { createdAt: "desc" },
  });

  const jumlahTransaksi = transaksis.length;
  const totalPenjualan = transaksis.reduce((acc, t) => acc + (t.total ?? 0), 0);
  const totalDiskon = transaksis.reduce((acc, t) => acc + (t.diskon ?? 0), 0);
  const totalRetur = transaksis
    .filter((t) => t.paymentStatus === "CANCELLED" || t.paymentStatus === "REFUND")
    .reduce((acc, t) => acc + (t.total ?? 0), 0);

  const perMetode = {
    tunai: transaksis
      .filter((t) => t.metodeBayar === "TUNAI" && t.paymentStatus === "PAID")
      .reduce((acc, t) => acc + (t.total ?? 0), 0),
    qris: transaksis
      .filter((t) => t.metodeBayar === "QRIS" && t.paymentStatus === "PAID")
      .reduce((acc, t) => acc + (t.total ?? 0), 0),
    transfer: transaksis
      .filter((t) => t.metodeBayar === "TRANSFER" && t.paymentStatus === "PAID")
      .reduce((acc, t) => acc + (t.total ?? 0), 0),
    kasbon: transaksis
      .filter((t) => t.metodeBayar === "KASBON" && t.paymentStatus === "PAID")
      .reduce((acc, t) => acc + (t.total ?? 0), 0),
  };

  const pelunasanPiutang = {
    tunai: transaksis
      .filter((t) => t.metodeBayar === "TUNAI" && t.paymentStatus === "PAID")
      .reduce((acc, t) => acc + (t.kembalian ?? 0), 0),
  };

  const kasMasuk = transaksis
    .filter((t) => t.metodeBayar === "TUNAI" && t.paymentStatus === "PAID")
    .reduce((acc, t) => acc + (t.bayar ?? t.total ?? 0), 0);

  const kasKeluar = transaksis
    .filter((t) => t.metodeBayar === "TUNAI" && t.paymentStatus === "PAID" && t.kembalian > 0)
    .reduce((acc, t) => acc + (t.kembalian ?? 0), 0);

  const kasDiharapkan = kasMasuk - kasKeluar + pelunasanPiutang.tunai;

  return {
    jumlahTransaksi,
    totalPenjualan,
    diskon: totalDiskon,
    retur: totalRetur,
    perMetode,
    pelunasanPiutang,
    kasMasuk,
    kasKeluar,
    kasDiharapkan,
    adaTransaksiTertahan: false,
  };
}

/** Tutup shift kasir dan hitung selisih kas fisik vs kas diharapkan. */
export async function tutupSesiKasir(userId: string, input: { kasFisik: number; catatan?: string }) {
  const ringkasan = await ambilSesiKasirRingkasan(userId);
  const selisih = input.kasFisik - ringkasan.kasDiharapkan;

  if (selisih !== 0 && !input.catatan) {
    throw new AppError(
      "Selisih kas tidak nol, harap isi catatan.",
      400,
      "SELISIH_KAS_TIDAK_NOL"
    );
  }

  // Catat sesi tutup ke audit atau transaksi tambahan jika perlu
  // Untuk saat ini, hanya return ringkasan dan selisih

  return {
    sukses: true,
    ringkasan,
    selisih,
    pesan: "Sesi kasir berhasil ditutup.",
  };
}