import { createContext, useContext } from "react";
import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Komponen dasar tabel Kasirku.
 *
 * Hanya berisi primitif (`Table`, `TableHeader`, `TableBody`, `TableRow`,
 * `TableHead`, `TableCell`, `TableCaption`). Logika data, pencarian, filter,
 * dan pagination ada di `DataTable`.
 */

export type TableDensity = "compact" | "comfortable";
export type TableAlign = "left" | "center" | "right";

type TableContextValue = {
  density: TableDensity;
  stickyHeader: boolean;
};

const TableContext = createContext<TableContextValue>({
  density: "compact",
  stickyHeader: false,
});

// Padding lebih kecil di HP supaya kolom Nama dan tombol Aksi tidak sempit.
const HEAD_PAD: Record<TableDensity, string> = {
  compact: "px-3 py-2 text-xs",
  comfortable: "px-3 py-3 text-sm sm:px-4",
};

const CELL_PAD: Record<TableDensity, string> = {
  compact: "px-3 py-2.5",
  comfortable: "px-3 py-3.5 sm:px-4",
};

const ALIGN: Record<TableAlign, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

interface TableProps extends ComponentPropsWithRef<"table"> {
  density?: TableDensity;
  /**
   * Header menempel di bawah app header saat halaman digulir.
   * Aktifkan ini hanya kalau tabel tidak berada di dalam container
   * ber-overflow (mis. `overflow-hidden` / `overflow-auto`).
   */
  stickyHeader?: boolean;
  /** Lebar kolom konsisten dengan `table-layout: fixed`. */
  fixedLayout?: boolean;
  /**
   * Izinkan scroll horizontal di layar sempit. Otomatis dimatikan saat
   * `stickyHeader` aktif karena `overflow` mematikan efek sticky.
   */
  scrollX?: boolean;
}

export function Table({
  density = "compact",
  stickyHeader = false,
  fixedLayout = false,
  scrollX = true,
  className,
  ...props
}: TableProps) {
  return (
    <TableContext.Provider value={{ density, stickyHeader }}>
      <div className={cn("w-full", !stickyHeader && scrollX && "overflow-x-auto")}>
        <table
          className={cn(
            "w-full border-collapse text-left text-sm text-app-text",
            fixedLayout && "table-fixed",
            className
          )}
          {...props}
        />
      </div>
    </TableContext.Provider>
  );
}

export function TableHeader({
  className,
  ...props
}: ComponentPropsWithRef<"thead">) {
  return <thead className={cn("border-b border-app-border", className)} {...props} />;
}

export function TableBody({
  className,
  ...props
}: ComponentPropsWithRef<"tbody">) {
  return <tbody className={cn("divide-y divide-app-border", className)} {...props} />;
}

export function TableRow({
  className,
  ...props
}: ComponentPropsWithRef<"tr">) {
  return (
    <tr
      className={cn("transition-colors hover:bg-app-subtle/60", className)}
      {...props}
    />
  );
}

interface TableHeadProps extends ComponentPropsWithRef<"th"> {
  align?: TableAlign;
}

export function TableHead({ align, className, ...props }: TableHeadProps) {
  const { density, stickyHeader } = useContext(TableContext);
  return (
    <th
      scope="col"
      className={cn(
        "font-medium whitespace-nowrap text-app-muted",
        HEAD_PAD[density],
        stickyHeader &&
          // top-12 (3rem) / sm:top-14 (3.5rem) = tinggi app Header yang sticky.
          "sticky top-12 z-10 bg-app-surface shadow-[0_1px_0_0_var(--app-border)] sm:top-14",
        align && ALIGN[align],
        className
      )}
      {...props}
    />
  );
}

interface TableCellProps extends ComponentPropsWithRef<"td"> {
  align?: TableAlign;
}

export function TableCell({ align, className, ...props }: TableCellProps) {
  const { density } = useContext(TableContext);
  return (
    <td
      className={cn("align-middle", CELL_PAD[density], align && ALIGN[align], className)}
      {...props}
    />
  );
}

export function TableCaption({
  className,
  ...props
}: ComponentPropsWithRef<"caption">) {
  return (
    <caption className={cn("mt-2 text-xs text-app-muted", className)} {...props} />
  );
}