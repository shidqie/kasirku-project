import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { IconButton } from "@/components/ui";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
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
  const statusLabel = online ? "Online" : "Offline";

  return (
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

        {/* Kanan: status, notifikasi, tema */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <span
            role="status"
            aria-label={statusLabel}
            title={statusLabel}
            className="mr-1 flex items-center gap-1.5 sm:mr-2"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                online ? "bg-success" : "bg-app-border"
              }`}
            />
            {/* Label teks hanya muncul di layar >= sm supaya mobile tetap lega */}
            <span className="hidden text-xs text-app-muted sm:inline">
              {statusLabel}
            </span>
          </span>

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
  );
}