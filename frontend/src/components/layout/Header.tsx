"use client";

import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { IconButton } from "@/components/ui";
import { useOnlineStatus } from "@/offline/useOnlineStatus";
import { useTheme } from "@/hooks/useTheme";

interface HeaderProps {
  title: string;
  storeName?: string;
}

export function Header({ title, storeName = "Kasirku" }: HeaderProps) {
  const online = useOnlineStatus();
  const { dark, toggle } = useTheme();

  return (
    <header className="sticky top-0 z-20 border-b border-app-muted-border bg-app-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between gap-3 px-4 sm:h-14 sm:px-6">
        <h1 className="flex min-w-0 items-center gap-1.5">
          <Logo className="h-6 w-6" />
          <span className="hidden text-sm text-app-muted min-[380px]:inline">
            {storeName}
          </span>
          <span className="hidden text-app-border min-[380px]:inline">/</span>
          <span className="truncate text-[15px] font-semibold tracking-tight text-app-text sm:text-base">
            {title}
          </span>
        </h1>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="flex items-center gap-1.5 rounded-full bg-app-subtle px-2.5 py-1 text-xs text-app-muted">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                online ? "bg-success" : "bg-app-border"
              }`}
            />
            {online ? "Online" : "Offline"}
          </span>

          <IconButton
            label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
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
