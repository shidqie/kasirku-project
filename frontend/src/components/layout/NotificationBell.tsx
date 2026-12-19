import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { IconButton } from "@/components/ui";
import { useNotifications } from "@/hooks/useNotifications";

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { items, unreadCount, markAsRead, markAllAsRead } = useNotifications(true);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <IconButton
        label="Notifikasi"
        onClick={() => setOpen((v) => !v)}
        size="sm"
        variant="ghost"
        icon={<Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />}
      />
      {unreadCount > 0 && (
        <span className="pointer-events-none absolute right-1 top-1 h-2 w-2 rounded-full bg-danger/15 px-1 text-[10px] font-semibold leading-none text-danger">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}

      {open && (
        <ul className="absolute right-0 mt-2 max-h-72 w-72 overflow-y-auto rounded-xl border border-app-muted-border bg-app-bg py-1 shadow-lg">
          <li className="flex items-center justify-between px-3 py-2 text-xs text-app-muted">
            <span>Notifikasi</span>
            {unreadCount > 0 && (
              <button
                onClick={() => void markAllAsRead()}
                className="hover:text-app-text focus-visible:outline-none"
              >
                Tandai semua dibaca
              </button>
            )}
          </li>

          {items.length === 0 ? (
            <li className="px-3 py-5 text-center text-sm text-app-muted">
              Tidak ada notifikasi
            </li>
          ) : (
            items.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => {
                    markAsRead(n.id);
                    setOpen(false);
                    if (n.type === "stok_menipis" || n.type === "stok_habis") {
                      navigate("/persediaan/stok");
                    } else if (n.relatedUserId) {
                      navigate(`/admin/verifikasi/${n.relatedUserId}`);
                    }
                  }}
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-app-subtle ${
                    n.isRead ? "text-app-muted" : "font-medium text-app-text"
                  }`}
                >
                  {n.message}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}