import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";

/* ---------------------------------------------------------------------------
 * StatGroup
 * Container statistik berdampingan: border atas-bawah (Card "minimal"),
 * pemisah vertikal di antara item (divide-x), tanpa border kiri-kanan luar.
 * ------------------------------------------------------------------------- */

const COLS = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
} as const;

type StatGroupProps = ComponentPropsWithRef<"div"> & {
  /** Jumlah kolom (sama di semua ukuran layar). Default 3. */
  cols?: keyof typeof COLS;
};

export function StatGroup({ cols = 3, className, ...props }: StatGroupProps) {
  return (
    <Card
      variant="minimal"
      className={cn("grid divide-x divide-app-border", COLS[cols], className)}
      {...props}
    />
  );
}

/* ---------------------------------------------------------------------------
 * Stat
 * Satu statistik: label di atas, nilai (+ suffix opsional) di bawah.
 * Mobile: teks & padding kecil; mulai sm: ukuran penuh.
 * `compact`: padding, jarak, dan ukuran angka lebih rapat (mulai sm).
 * ------------------------------------------------------------------------- */

type StatProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  label: ReactNode;
  value: ReactNode;
  suffix?: ReactNode;
  /** Class tambahan untuk nilai, mis. warna "text-danger". */
  valueClassName?: string;
  /** Padding & ukuran angka lebih rapat. */
  compact?: boolean;
};

export function Stat({
  label,
  value,
  suffix,
  valueClassName,
  compact = false,
  className,
  ...props
}: StatProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 p-3",
        compact ? "sm:gap-1 sm:px-5 sm:py-3" : "sm:gap-3 sm:p-6",
        className
      )}
      {...props}
    >
      <span className="line-clamp-2 text-[11px] leading-tight text-app-muted sm:text-sm">
        {label}
      </span>
      <div className="mt-auto flex min-w-0 flex-wrap items-baseline gap-x-1 gap-y-0.5 sm:gap-x-1.5">
        <span
          className={cn(
            "truncate text-base font-medium leading-tight tracking-tight tabular-nums",
            compact ? "sm:text-2xl" : "sm:text-3xl",
            valueClassName
          )}
        >
          {value}
        </span>
        {suffix != null && (
          <span className="text-[11px] leading-tight text-app-muted sm:text-sm">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}