import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Size = "narrow" | "default" | "wide";

/* Lebar maksimum konten, ikut membesar di layar lebar */
const SIZE: Record<Size, string> = {
  narrow: "max-w-md sm:max-w-lg", // form tunggal (ubah password, login)
  default: "max-w-5xl 2xl:max-w-6xl", // dashboard, daftar, laporan
  wide: "max-w-7xl 2xl:max-w-[88rem]", // tabel lebar
};

type Props = {
  size?: Size;
  className?: string;
  children: ReactNode;
};

/**
 * Satu-satunya tempat margin halaman diatur.
 * - Samping: 16 → 24 → 32 → 40 → 48 px (mobile → 2xl)
 * - Atas: 20 px mobile, 32 px md+
 * - Bawah mobile: 96 px + safe area (iPhone) supaya tidak tertutup BottomNav
 * - Bawah md+: 32 px
 */
export function PageContainer({ size = "default", className, children }: Props) {
  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0 px-4 pt-5 sm:px-6 md:px-8 md:pt-8 lg:px-10 2xl:px-12",
        "pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8",
        SIZE[size],
        className
      )}
    >
      {children}
    </div>
  );
}