import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { useProfilToko } from "@/lib/profileToko";
import { IconButton } from "@/components/ui";
import { useTheme } from "@/hooks/useTheme";

type Props = {
  title: string;
  description?: string;
  children: ReactNode;
};

/** Kerangka halaman auth satu kolom (verifikasi, lupa, dan atur ulang password). */
export function AuthCardLayout({ title, description, children }: Props) {
  const { dark, toggle } = useTheme();
  const namaToko = useProfilToko().namaToko.trim() || "Kasirku";

  return (
    <div className="flex min-h-screen flex-col bg-app-bg px-4 py-6 text-app-text sm:px-6 md:px-10 md:py-8">
      <div className="mx-auto flex w-full max-w-sm items-center justify-between gap-2">
        <Link
          to="/login"
          className="flex items-center gap-2 text-sm font-medium text-app-text"
        >
          <Logo className="h-7 w-7" />
          {namaToko}
        </Link>
        <IconButton
          label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
          icon={
            dark ? (
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )
          }
          onClick={toggle}
          variant="ghost"
          size="sm"
          className="rounded-full"
        />
      </div>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
        <div className="rounded-xl border border-app-border bg-app-surface p-5 sm:p-6">
          <header className="mb-5 space-y-1.5 text-center">
            <h1 className="text-xl font-semibold tracking-tight text-app-text">
              {title}
            </h1>
            {description && (
              <p className="text-sm text-app-muted">{description}</p>
            )}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
