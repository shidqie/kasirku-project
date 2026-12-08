import { PaymentStatus, Role } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { AppError, ForbiddenError, NotFoundError } from "../../shared/errors.js";
import {
  getPresignedObjectUrl,
  isObjectStorageConfigured,
  uploadObject,
  validateImageUpload,
} from "../../shared/storage.js";
import {
  formatPembayaranConfig,
  getOrCreatePengaturanToko,
} from "../pengaturan/pengaturan.routes.js";

const VERIFIER_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.KASIR];

export function assertVerifierRole(role: string) {
  if (!VERIFIER_ROLES.includes(role as Role)) {
    throw new ForbiddenError("Anda tidak memiliki izin untuk memverifikasi pembayaran.");
  }
}

export async function signProofUrl(key: string | null | undefined): Promise<string | null> {
  if (!key || !isObjectStorageConfigured()) return null;
  try {
    return await getPresignedObjectUrl(key, 3600);
  } catch {
    return null;
  }
}

export async function createOrReuseQrisPayment(
  transactionId: string,
  userId: string
) {
  const cfg = await getOrCreatePengaturanToko();
  if (!cfg.qrisEnabled || !cfg.qrisImageKey) {
    throw new AppError(
      "QRIS statis toko belum diaktifkan atau belum dikonfigurasi.",
      400,
      "QRIS_NOT_CONFIGURED"
    );
  }

  const transaksi = await prisma.transaksi.findUnique({
    where: { id: transactionId },
    include: {
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!transaksi) {
    throw new NotFoundError("Transaksi tidak ditemukan.");
  }
  if (transaksi.metodeBayar !== "QRIS") {
    throw new AppError("Transaksi ini bukan metode QRIS.", 400, "INVALID_METHOD");
  }
  if (transaksi.paymentStatus === "PAID") {
    throw new AppError("Transaksi ini sudah lunas.", 400, "ALREADY_PAID");
  }

  const existingActive = transaksi.payments.find(
    (p) => p.status === "PENDING" || p.status === "WAITING_VERIFICATION"
  );
  if (existingActive) {
    return existingActive;
  }

  const paymentReference = `QRIS-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const created = await prisma.payment.create({
    data: {
      paymentReference,
      transactionId: transaksi.id,
      amount: transaksi.total,
      method: "QRIS",
      qrisType: "STATIC",
      status: "PENDING",
    },
  });

  await prisma.auditLog.create({
    data: {
      userId,
      aksi: "QRIS_PAYMENT_CREATED",
      entitas: "Payment",
      entitasId: created.id,
      detail: {
        paymentId: created.id,
        transactionId: transaksi.id,
        amount: created.amount,
      },
    },
  });

  return created;
}

export async function getPaymentDetail(
  paymentId: string,
  requester: { id: string; role: string }
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      transaction: {
        include: {
          pelanggan: { select: { id: true, nama: true } },
          items: true,
        },
      },
      verifier: { select: { id: true, nama: true } },
    },
  });

  if (!payment) {
    throw new NotFoundError("Data pembayaran tidak ditemukan.");
  }

  const isStaff = VERIFIER_ROLES.includes(requester.role as Role);
  if (!isStaff && payment.transaction.userId !== requester.id) {
    throw new ForbiddenError("Anda tidak memiliki izin mengakses pembayaran ini.");
  }

  const [storeQris, proofSignedUrl] = await Promise.all([
    formatPembayaranConfig(),
    signProofUrl(payment.proofUrl),
  ]);

  return {
    ...payment,
    proofSignedUrl,
    storeQris,
  };
}

export async function uploadQrisProof(
  paymentId: string,
  requester: { id: string; role: string },
  input: { filename: string; contentType: string; base64: string }
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { transaction: true },
  });

  if (!payment) {
    throw new NotFoundError("Data pembayaran tidak ditemukan.");
  }

  const isStaff = VERIFIER_ROLES.includes(requester.role as Role);
  if (!isStaff && payment.transaction.userId !== requester.id) {
    throw new ForbiddenError("Anda tidak memiliki izin mengunggah bukti untuk pembayaran ini.");
  }

  if (payment.status === "SUCCESS" || payment.transaction.paymentStatus === "PAID") {
    throw new AppError("Pembayaran sudah terverifikasi lunas.", 400, "ALREADY_VERIFIED");
  }
  if (payment.status === "CANCELLED" || payment.status === "EXPIRED") {
    throw new AppError("Pembayaran sudah dibatalkan atau kedaluwarsa.", 400, "INVALID_STATUS");
  }

  const cfg = await getOrCreatePengaturanToko();
  const { buffer, ext, mime } = validateImageUpload(
    input.filename,
    input.contentType,
    input.base64,
    cfg.qrisMaxFileSizeMb
  );

  const key = `payments/qris/${payment.transactionId}/${payment.id}-proof.${ext}`;
  await uploadObject(key, buffer, mime);

  const now = new Date();
  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: {
      proofUrl: key,
      proofUploadedAt: now,
      status: PaymentStatus.WAITING_VERIFICATION,
      rejectionReason: null,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: requester.id,
      aksi: "QRIS_PROOF_UPLOADED",
      entitas: "Payment",
      entitasId: payment.id,
      detail: {
        paymentId: payment.id,
        transactionId: payment.transactionId,
        key,
      },
    },
  });

  const proofSignedUrl = await signProofUrl(updated.proofUrl);
  return { ...updated, proofSignedUrl };
}

export async function listWaitingVerificationPayments() {
  const rows = await prisma.payment.findMany({
    where: {
      method: "QRIS",
      status: PaymentStatus.WAITING_VERIFICATION,
    },
    orderBy: { proofUploadedAt: "asc" },
    include: {
      transaction: {
        select: {
          id: true,
          kode: true,
          total: true,
          createdAt: true,
          paymentStatus: true,
          pelanggan: { select: { id: true, nama: true } },
        },
      },
    },
  });

  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      proofSignedUrl: await signProofUrl(row.proofUrl),
    }))
  );
}

export async function listPaymentHistory(statusFilter: string, limit: number) {
  const rows = await prisma.payment.findMany({
    where:
      statusFilter && statusFilter !== "ALL"
        ? { status: statusFilter as PaymentStatus }
        : undefined,
    take: limit,
    orderBy: { createdAt: "desc" },
    include: {
      transaction: {
        select: {
          id: true,
          kode: true,
          total: true,
          createdAt: true,
          pelanggan: { select: { id: true, nama: true } },
        },
      },
      verifier: { select: { id: true, nama: true } },
    },
  });

  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      proofSignedUrl: await signProofUrl(row.proofUrl),
    }))
  );
}

export async function verifyQrisPayment(
  paymentId: string,
  verifier: { id: string; role: string }
) {
  assertVerifierRole(verifier.role);

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: {
        transaction: {
          include: { items: true },
        },
      },
    });

    if (!payment) {
      throw new NotFoundError("Data pembayaran tidak ditemukan.");
    }
    if (payment.status === PaymentStatus.SUCCESS) {
      throw new AppError("Pembayaran ini sudah diverifikasi sebelumnya.", 409, "ALREADY_VERIFIED");
    }
    if (payment.status !== PaymentStatus.WAITING_VERIFICATION) {
      throw new AppError(
        "Pembayaran belum memiliki bukti atau tidak dalam status menunggu verifikasi.",
        400,
        "INVALID_PAYMENT_STATUS"
      );
    }
    if (payment.transaction.paymentStatus === "PAID") {
      throw new AppError("Transaksi sudah berstatus lunas.", 409, "TRANSACTION_ALREADY_PAID");
    }

    // Kurangi stok tepat satu kali secara atomik
    for (const item of payment.transaction.items) {
      const updatedProduk = await tx.produk.updateMany({
        where: {
          id: item.produkId,
          stok: { gte: item.qty },
        },
        data: {
          stok: { decrement: item.qty },
        },
      });
      if (updatedProduk.count === 0) {
        throw new AppError(
          `Stok ${item.namaProduk} tidak mencukupi untuk menyelesaikan transaksi.`,
          422,
          "OUT_OF_STOCK"
        );
      }
    }

    const now = new Date();
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.SUCCESS,
        verifiedAt: now,
        verifiedBy: verifier.id,
        rejectionReason: null,
      },
    });

    const updatedTransaction = await tx.transaksi.update({
      where: { id: payment.transactionId },
      data: {
        paymentStatus: "PAID",
        paidAt: now,
        bayar: payment.amount,
        kembalian: 0,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: verifier.id,
        aksi: "QRIS_PAYMENT_VERIFIED",
        entitas: "Payment",
        entitasId: payment.id,
        detail: {
          paymentId: payment.id,
          transactionId: payment.transactionId,
          amount: payment.amount,
        },
      },
    });

    return { payment: updatedPayment, transaction: updatedTransaction };
  });

  return result;
}

export async function rejectQrisPayment(
  paymentId: string,
  verifier: { id: string; role: string },
  reason: string
) {
  assertVerifierRole(verifier.role);

  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundError("Data pembayaran tidak ditemukan.");
    }
    if (payment.status === PaymentStatus.SUCCESS) {
      throw new AppError("Pembayaran yang sudah berhasil tidak dapat ditolak.", 400, "ALREADY_VERIFIED");
    }
    if (payment.status !== PaymentStatus.WAITING_VERIFICATION) {
      throw new AppError(
        "Hanya pembayaran yang menunggu verifikasi yang dapat ditolak.",
        400,
        "INVALID_PAYMENT_STATUS"
      );
    }

    const now = new Date();
    const updated = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.REJECTED,
        rejectionReason: reason.trim(),
        verifiedAt: now,
        verifiedBy: verifier.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: verifier.id,
        aksi: "QRIS_PAYMENT_REJECTED",
        entitas: "Payment",
        entitasId: payment.id,
        detail: {
          paymentId: payment.id,
          transactionId: payment.transactionId,
          reason: reason.trim(),
        },
      },
    });

    return updated;
  });
}
