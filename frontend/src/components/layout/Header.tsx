import { useCallback, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { OfflineSyncDrawer } from "@/components/layout/OfflineSyncDrawer";
import { IconButton } from "@/components/ui";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { offlineDb } from "@/offline/db";
import { subscribeQueueChange } from "@/offline/queue";
import { subscribeSyncing } from "@/offline/sync";
import { useTheme } from "@/hooks/useTheme";
import { Can } from "@/components/auth/Can";
import { PERMISSIONS } from "@/lib/permissions";

interface HeaderProps {
  title: string;
  /**
   * Default: header selebar konten (sejajar dengan sidebar dan isi halaman).
   * Isi true hanya untuk halaman sempit yang kontennya dibatasi max-w-5xl.
   */
  contained?: boolean;
}

export function Header({ title, contained = false }: HeaderProps) {
  const online = useOnlineStatus();
  const { dark, toggle } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);

  const refreshCounts = useCallback(async () => {
    try {
      const [pending, failed] = await Promise.all([
        offlineDb.operations.where("status").equals("pending").count(),
        offlineDb.operations.where("status").equals("failed").count(),
      ]);
      setPendingCount(pending);
      setFailedCount(failed);
    } catch {
      setPendingCount(0);
      setFailedCount(0);
    }
  }, []);

  useEffect(() => {
    void refreshCounts();
    const unsubQueue = subscribeQueueChange(() => {
      void refreshCounts();
    });
    const unsubSync = subscribeSyncing((active) => {
      setSyncing(active);
      if (!active) void refreshCounts();
    });
    return () => {
      unsubQueue();
      unsubSync();
    };
  }, [online, refreshCounts]);

  const statusLabel = syncing
    ? "Menyinkronkan..."
    : !online
      ? "Offline"
      : failedCount > 0
        ? `${failedCount} gagal sinkron`
        : pendingCount > 0
          ? `${pendingCount} menunggu sinkron`
          : "Online";

  const dotClass = syncing
    ? "animate-pulse bg-warning"
    : !online
      ? "bg-app-border"
      : failedCount > 0
        ? "bg-danger"
        : pendingCount > 0
          ? "bg-warning"
          : "bg-success";

  return (
    <>
      <header
        className="sticky top-0 z-20 border-b border-app-muted-border bg-app-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-md print:hidden"
      >
        <div
          className={`flex h-12 items-center justify-between gap-2 px-3 sm:h-14 sm:gap-4 sm:px-6 ${
            contained ? "mx-auto w-full max-w-5xl" : "w-full"
          }`}
        >
          {/* Kiri: logo + judul */}
          <h1 className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <Logo className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
            <span className="truncate text-sm font-semibold text-app-text sm:text-[15px]">
              {title}
            </span>
          </h1>

          {/* Kanan: status/sync, notifikasi, tema */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              role="status"
              aria-label={`${statusLabel}. Klik untuk melihat data offline dan sinkronisasi`}
              title={`${statusLabel} — klik untuk lihat data offline & sinkron`}
              className="mr-1 flex items-center gap-1.5 rounded-full px-2 py-1 outline-none transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary sm:mr-2"
            >
              <span className={`h-2 w-2 rounded-full ${dotClass}`} />
              {/* Label teks hanya muncul di layar >= sm supaya mobile tetap lega */}
              <span className="hidden text-xs text-app-muted sm:inline">
                {statusLabel}
              </span>
            </button>

            <Can permission={PERMISSIONS.penggunaRead}>
              <NotificationBell />
            </Can>

            <IconButton
              label={dark ? "Mode terang" : "Mode gelap"}
              onClick={toggle}
              size="sm"
              variant="ghost"
              icon={
                dark ? (
                  <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
                ) : (
                  <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                )
              }
            />
          </div>
        </div>
      </header>

      <OfflineSyncDrawer
        open={drawerOpen}
        online={online}
        onClose={() => setDrawerOpen(false)}
        onSynced={refreshCounts}
      />
    </>
  );
}
