import { createContext, useContext } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";

/* ---------------------------------------------------------------------------
 * StatGroup
 * Container statistik berdampingan. Dua varian:
 *  - "joined" (default): satu Card "minimal" dengan border atas-bawah,
 *    pemisah vertikal di antara item (divide-x), tanpa border kiri-kanan luar.
 *  - "cards": tiap Stat jadi Card sendiri (label kecil muted, nilai tebal kecil,
 *    rata kiri), dipisah gap. Sama dengan kartu ringkasan di halaman Pelanggan.
 * ------------------------------------------------------------------------- */

type StatVariant = "joined" | "cards";

const StatVariantContext = createContext<StatVariant>("joined");

const COLS = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
} as const;

/** Kolom responsif untuk varian "cards" (1 kolom di HP kalau kartunya lebar). */
const CARD_COLS = {
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
} as const;

type StatGroupProps = ComponentPropsWithRef<"div"> & {
  /** Jumlah kolom. Default 3. Varian "joined": sama di semua layar; "cards": responsif. */
  cols?: keyof typeof COLS;
  /** Gaya tampilan. Default "joined". */
  variant?: StatVariant;
};

export function StatGroup({
  cols = 3,
  variant = "joined",
  className,
  ...props
}: StatGroupProps) {
  if (variant === "cards") {
    return (
      <StatVariantContext.Provider value="cards">
        <div className={cn("grid gap-3", CARD_COLS[cols], className)} {...props} />
      </StatVariantContext.Provider>
    );
  }
  return (
    <StatVariantContext.Provider value="joined">
      <Card
        variant="minimal"
        className={cn("grid divide-x divide-app-border", COLS[cols], className)}
        {...props}
      />
    </StatVariantContext.Provider>
  );
}

/* ---------------------------------------------------------------------------
 * Stat
 * Satu statistik: label di atas, nilai (+ suffix opsional) di bawah.
 * Varian "joined": mobile teks & padding kecil; mulai sm ukuran penuh.
 *   `compact`: padding, jarak, dan ukuran angka lebih rapat (mulai sm).
 * Varian "cards" (diambil dari StatGroup): Card p-4, label xs, nilai sm tebal.
 * ------------------------------------------------------------------------- */

type StatProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  label: ReactNode;
  value: ReactNode;
  suffix?: ReactNode;
  /** Class tambahan untuk nilai, mis. warna "text-danger". */
  valueClassName?: string;
  /** Padding & ukuran angka lebih rapat (hanya varian "joined"). */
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
  const variant = useContext(StatVariantContext);

  if (variant === "cards") {
    return (
      <Card className={cn("min-w-0 p-4", className)} {...props}>
        <div className="text-xs text-app-muted">{label}</div>
        <div
          className={cn(
            "mt-0.5 text-sm font-semibold tabular-nums [overflow-wrap:anywhere]",
            valueClassName
          )}
        >
          {value}
          {suffix != null && <span className="ml-1">{suffix}</span>}
        </div>
      </Card>
    );
  }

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