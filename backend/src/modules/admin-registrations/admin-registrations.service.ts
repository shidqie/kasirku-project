import { Prisma, StatusAkun } from "@prisma/client";
import { prisma } from "../../shared/db.js";
import { catatAudit } from "../../shared/audit.js";
import {
  sendAccountApprovedEmail,
  sendAccountRejectedEmail,
} from "../../shared/mail.js";
import { ConflictError, NotFoundError } from "../../shared/errors.js";

/** Terjemahan status dari API (huruf kecil) ke enum Prisma. */
const STATUS_MAP = {
  pending: StatusAkun.PENDING,
  active: StatusAkun.ACTIVE,
  rejected: StatusAkun.REJECTED,
  suspended: StatusAkun.SUSPENDED,
} as const;

export type RegistrationStatusInput = keyof typeof STATUS_MAP;

const registrationSelect = {
  id: true,
  nama: true,
  email: true,
  role: true,
  status: true,
  rejectionReason: true,
  verifiedAt: true,
  emailVerifiedAt: true,
  createdAt: true,
  verifiedByUser: { select: { id: true, nama: true } },
} satisfies Prisma.UserSelect;

export async function listRegistrations(status: RegistrationStatusInput) {
  return prisma.user.findMany({
    where: { status: STATUS_MAP[status] },
    orderBy: { createdAt: "asc" },
    select: registrationSelect,
  });
}

export async function getRegistration(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: registrationSelect,
  });

  if (!user) {
    throw new NotFoundError("Pendaftar tidak ditemukan");
  }

  return user;
}

async function assertPending(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!user) {
    throw new NotFoundError("Pendaftar tidak ditemukan");
  }
  if (user.status !== StatusAkun.PENDING) {
    throw new ConflictError("Pendaftaran ini sudah diproses");
  }
}

/** Tandai semua notifikasi pendaftaran terkait sebagai dibaca (semua admin). */
async function markRegistrationNotificationsRead(
  tx: Prisma.TransactionClient,
  pendaftarId: string
) {
  await tx.notification.updateMany({
    where: {
      relatedUserId: pendaftarId,
      type: "new_registration",
      isRead: false,
    },
    data: { isRead: true },
  });
}

async function findRegistration(
  tx: Prisma.TransactionClient,
  id: string
) {
  return tx.user.findUniqueOrThrow({
    where: { id },
    select: registrationSelect,
  });
}

export async function approveRegistration(id: string, adminId: string) {
  await assertPending(id);

  const data = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: { id, status: StatusAkun.PENDING },
      data: {
        status: StatusAkun.ACTIVE,
        verifiedBy: adminId,
        verifiedAt: new Date(),
        rejectionReason: null,
        aktif: true,
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError("Pendaftaran ini sudah diproses");
    }

    await markRegistrationNotificationsRead(tx, id);
    await catatAudit(tx, {
      userId: adminId,
      aksi: "SETUJUI_PENDAFTARAN",
      entitas: "User",
      entitasId: id,
    });

    return findRegistration(tx, id);
  });

  try {
    await sendAccountApprovedEmail(data.email, data.nama);
  } catch {
    console.error("Gagal mengirim email persetujuan akun.");
  }

  return data;
}

export async function rejectRegistration(
  id: string,
  adminId: string,
  reason: string
) {
  await assertPending(id);

  const data = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: { id, status: StatusAkun.PENDING },
      data: {
        status: StatusAkun.REJECTED,
        rejectionReason: reason.trim(),
        verifiedBy: adminId,
        verifiedAt: new Date(),
        // Cabut sesi yang mungkin masih hidup.
        tokenVersion: { increment: 1 },
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError("Pendaftaran ini sudah diproses");
    }

    await markRegistrationNotificationsRead(tx, id);
    await catatAudit(tx, {
      userId: adminId,
      aksi: "TOLAK_PENDAFTARAN",
      entitas: "User",
      entitasId: id,
      detail: { reason: reason.trim() },
    });

    return findRegistration(tx, id);
  });

  try {
    await sendAccountRejectedEmail(data.email, data.nama, data.rejectionReason ?? reason);
  } catch {
    console.error("Gagal mengirim email penolakan akun.");
  }

  return data;
}
