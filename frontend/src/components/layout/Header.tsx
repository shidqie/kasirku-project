import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { IconButton } from "@/components/ui";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useTheme } from "@/hooks/useTheme";
import type { Role } from "@/types";

interface HeaderProps {
  title: string;
  role?: Role;
}

export function Header({ title, role }: HeaderProps) {
  const online = useOnlineStatus();
  const { dark, toggle } = useTheme();

  return (
    <header className="sticky top-0 z-20 border-b border-app-muted-border bg-app-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-4 sm:px-6">
        <h1 className="flex min-w-0 items-center gap-2">
          <Logo className="h-6 w-6" />
          <span className="truncate text-[15px] font-semibold text-app-text">
            {title}
          </span>
        </h1>

        <div className="flex items-center gap-1">
          <span
            title={online ? "Online" : "Offline"}
            className={`mr-1 h-2 w-2 rounded-full ${
              online ? "bg-success" : "bg-app-border"
            }`}
          />
          {role === "ADMIN" && <NotificationBell />}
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