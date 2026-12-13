import { prisma } from "../../shared/db.js";
import { NotFoundError } from "../../shared/errors.js";

const MAX_NOTIFICATIONS = 50;

export async function listNotifications(userId: string) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: MAX_NOTIFICATIONS,
    select: {
      id: true,
      type: true,
      message: true,
      relatedUserId: true,
      isRead: true,
      createdAt: true,
    },
  });
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<void> {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  });

  if (result.count === 0) {
    throw new NotFoundError("Notifikasi tidak ditemukan");
  }
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  return result.count;
}
