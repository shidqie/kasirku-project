import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

export interface AppNotification {
  id: string;
  type: "new_registration" | "stok_menipis" | "stok_habis" | string;
  message: string;
  relatedUserId: string | null;
  isRead: boolean;
  createdAt: string; // ISO string
}

const POLL_INTERVAL = 30_000; // 30 detik

export function useNotifications(enabled: boolean) {
  const [items, setItems] = useState<AppNotification[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await apiFetch<AppNotification[]>("/notifications");
      setItems(data);
    } catch {
      // offline / sesi berakhir: pertahankan data terakhir
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return;
    }

    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_INTERVAL);

    return () => clearInterval(timer);
  }, [enabled, refresh]);

  const markAsRead = useCallback(async (id: string) => {
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
    } catch {
      // biarkan status optimistis; polling berikutnya akan menyelaraskan
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
    } catch {
      // idem
    }
  }, []);

  const unreadCount = items.filter((n) => !n.isRead).length;

  return { items, unreadCount, markAsRead, markAllAsRead, refresh };
}
