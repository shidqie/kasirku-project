"use client";

import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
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
    <header className="sticky top-0 z-20 border-b border-neutral-100 bg-white/80 backdrop-blur-md dark:border-neutral-900 dark:bg-neutral-950/80">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between gap-3 px-4 sm:h-14 sm:px-6">
        <h1 className="flex min-w-0 items-center gap-1.5">
          <Logo className="h-6 w-6" />
          <span className="hidden text-sm text-neutral-400 dark:text-neutral-500 min-[380px]:inline">
            {storeName}
          </span>
          <span className="hidden text-neutral-300 dark:text-neutral-700 min-[380px]:inline">/</span>
          <span className="truncate text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-white sm:text-base">
            {title}
          </span>
        </h1>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="flex items-center gap-1.5 rounded-full bg-neutral-50 px-2.5 py-1 text-xs text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                online ? "bg-emerald-500" : "bg-neutral-300 dark:bg-neutral-600"
              }`}
            />
            {online ? "Online" : "Offline"}
          </span>

          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-900 active:scale-95 dark:text-neutral-500 dark:hover:bg-neutral-900 dark:hover:text-white"
          >
            {dark ? (
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}