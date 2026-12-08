import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type StatTone = "default" | "danger" | "warning" | "success" | "info";

const toneClass: Record<StatTone, string> = {
  default: "text-app-text",
  danger: "text-rose-700",
  warning: "text-amber-800",
  success: "text-emerald-700",
  info: "text-sky-700",
};

export type CardStatItem = {
  /** Unique key untuk item */
  id?: string;
  /** Label kecil di atas, mis. "Total pelanggan" */
  label: ReactNode;
  /** Nilai utama (besar & tebal), mis. 6 atau "Rp 764.500" */
  value: ReactNode;
  /** Teks pendamping setelah nilai, mis. "orang" atau "dari 6 orang" */
  unit?: ReactNode;
  /** Warna nilai utama */
  tone?: StatTone;
};

type CardStatsProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  items: CardStatItem[];
};

/**
 * Baris ringkasan statistik (label, nilai, unit) dengan pemisah vertikal.
 * Responsive: 1 kolom di mobile (dipisah garis horizontal),
 * sejajar dengan pemisah vertikal mulai breakpoint `sm`.
 */
export function CardStats({ items, className, ...props }: CardStatsProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 divide-y divide-app-border sm:divide-x sm:divide-y-0",
        className
      )}
      {...props}
    >
      {items.map((item, i) => (
        <div
          key={item.id ?? i}
          // Mobile: baris (label kiri, nilai kanan). sm+: kolom bertumpuk.
          className="flex min-w-0 items-center justify-between gap-3 px-3 py-2 sm:block sm:px-4"
        >
          <p className="truncate text-xs text-app-muted">{item.label}</p>
          <p className="flex shrink-0 items-baseline gap-1 sm:mt-0.5 sm:shrink">
            <span
              className={cn(
                "text-lg font-semibold tracking-tight tabular-nums",
                toneClass[item.tone ?? "default"]
              )}
            >
              {item.value}
            </span>
            {item.unit ? (
              <span className="text-xs text-app-muted">{item.unit}</span>
            ) : null}
          </p>
        </div>
      ))}
    </div>
  );
}

/**
 * Kotak tipis (border halus, rounded, tanpa background) berisi CardStats.
 * Padding ada di tiap item (bukan di kotak) supaya pemisah vertikal
 * menyambung penuh dari border atas sampai border bawah.
 * Pakai langsung di halaman, di atas search bar / tabs.
 */
export function SummaryPage({
  items,
  className,
  ...props
}: CardStatsProps) {
  return (
    <div
      className={cn("rounded-xl border border-app-border", className)}
      {...props}
    >
      <CardStats
        items={items}
        className={cn(
          // jumlah kolom mengikuti jumlah item di layar sm ke atas
          items.length === 2 && "sm:grid-cols-2",
          items.length === 3 && "sm:grid-cols-3",
          items.length === 4 && "sm:grid-cols-4"
        )}
      />
    </div>
  );
}

/* ---------------------------------------------------------------
   Contoh pemakaian:

   <SummaryPage
     items={[
       { label: "Total pelanggan", value: 6, unit: "orang" },
       { label: "Total saldo piutang", value: "Rp 764.500", tone: "danger" },
       {
         label: "Pelanggan berutang",
         value: 5,
         unit: "dari 6 orang",
         tone: "warning",
       },
     ]}
   />
---------------------------------------------------------------- */