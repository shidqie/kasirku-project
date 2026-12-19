import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode, UIEvent } from "react";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Empty } from "@/components/ui/Empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./Table";
import {
  DataTableToolbar,
  type FilterConfig,
  type FilterValues,
} from "./DataTableToolbar";
import { Pagination } from "./Pagination";

/**
 * DataTable
 *
 * Komponen tabel utama yang mengatur:
 *  - definisi kolom + baris responsif (kolom sekunder ditumpuk di bawah kolom pertama)
 *  - pencarian & filter (lewat `DataTableToolbar`)
 *  - pagination + pilihan jumlah baris per halaman
 *  - loading, empty, dan error state
 *  - sticky header & fixed table layout
 *  - baris yang bisa dibuka sebagai dropdown (`expandedRowId` + `renderExpanded`)
 *  - pagination per kelompok (`getRowGroupId`), mis. produk induk + variannya
 *
 * Data yang masuk diasumsikan sudah difilter oleh halaman. Saat `search` atau
 * `filterValues` berubah, halaman aktif otomatis kembali ke halaman pertama.
 *
 * Mode `scrollInside`: DataTable mengisi tinggi parent-nya (parent harus punya
 * tinggi yang jelas dan bersifat flex/`min-h-0`). Toolbar dan pagination tetap
 * diam, hanya area tabel yang scroll, dan header kolom menempel di atas area itu.
 * Scrollbar dimulai tepat di bawah header (tidak menimpa header), dan header
 * mendapat bayangan tipis saat isi tabel sudah ter-scroll. Scrollbar hanya
 * terlihat saat kursor di atas tabel atau saat sedang di-scroll.
 *
 * Baris terbuka (mode `scrollInside`): baris yang sedang dibuka menempel (sticky)
 * tepat di bawah header selama detailnya masih terlihat. Tiap baris + detailnya
 * dibungkus <tbody> sendiri, sehingga sticky dibatasi oleh detail baris itu saja.
 */

export type Breakpoint = "sm" | "md" | "lg" | "xl" | "2xl";

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  align?: "left" | "right" | "center";
  /** Kolom disembunyikan di bawah breakpoint ini. Isinya ditumpuk di bawah kolom pertama. */
  hideBelow?: Breakpoint;
  /** Label kecil di depan nilai saat ditumpuk di mobile (mis. "Sejak"). */
  mobileLabel?: string;
  /**
   * Render khusus saat ditumpuk di mobile. Default: sama dengan `cell`.
   * Kembalikan null/undefined/false supaya kolom ini tidak ditumpuk sama sekali.
   */
  mobileCell?: (row: T) => ReactNode;
  width?: string;
  nowrap?: boolean;
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: readonly T[];
  getRowId: (row: T) => string | number;
  /**
   * Opsional. Baris yang berurutan dan punya id kelompok sama (mis. produk induk
   * + variannya) tidak akan dipisah antar halaman. Jika diisi, pagination menghitung
   * kelompok, bukan baris: `pageSize` = jumlah kelompok per halaman, dan teks
   * "x–y dari n" juga menghitung kelompok. Baris dalam satu kelompok harus berurutan.
   */
  getRowGroupId?: (row: T) => string | number;

  // Status
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;

  // Toolbar (opsional)
  search?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  /** Aksi di ujung kanan kolom pencarian (mis. tombol scan barcode). */
  searchTrailing?: ReactNode;
  filters?: FilterConfig[];
  filterValues?: FilterValues;
  onFilterChange?: (values: FilterValues) => void;

  // Pagination
  /** Aktifkan pagination (default true). */
  paginated?: boolean;
  defaultPageSize?: number;
  /**
   * Jumlah baris tetap di desktop (sm ke atas). Pilihan "baris per halaman" disembunyikan
   * di desktop dan selalu menampilkan sejumlah ini. Mobile tetap memakai pilihan pengguna
   * (mulai dari `defaultPageSize`). Default 10. Isi `null` untuk mematikan.
   */
  desktopPageSize?: number | null;
  pageSizeOptions?: number[];
  /** Kata benda untuk teks status, mis. "pelanggan". */
  noun?: string;

  // Presentasi
  onRowClick?: (row: T) => void;
  /**
   * Id baris yang sedang terbuka sebagai dropdown (null = semua tertutup).
   * Dipakai bersama `renderExpanded`. Halaman tabel otomatis berpindah ke
   * halaman yang memuat baris ini.
   */
  expandedRowId?: string | number | null;
  /** Isi dropdown di bawah baris yang terbuka, selebar tabel. */
  renderExpanded?: (row: T) => ReactNode;
  stickyHeader?: boolean;
  fixedLayout?: boolean;
  skeletonRows?: number;
  /**
   * Scroll di dalam tabel: toolbar & pagination diam, hanya baris yang scroll.
   * Default false supaya halaman lain tidak berubah. Parent harus punya tinggi
   * yang jelas (flex child dengan `min-h-0`).
   */
  scrollInside?: boolean;
  /**
   * Class tambahan untuk semua <th>, terutama warna latar header.
   * Default: "bg-app-bg" (sama dengan latar halaman).
   */
  headerClassName?: string;
  className?: string;
}

/** Breakpoint "desktop" untuk DataTable (sama dengan breakpoint `sm` Tailwind & Pagination). */
const DESKTOP_QUERY = "(min-width: 640px)";

/** Pantau media query. Aman untuk SSR (awalnya false). */
function useMediaQuery(query: string): boolean {
  const get = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false;
  const [matches, setMatches] = useState(get);

  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** Kolom nominal Rupiah: rata kanan, angka tabular. */
export function currencyColumn<T>(
  id: string,
  header: ReactNode,
  getValue: (row: T) => number,
  extra: Partial<DataTableColumn<T>> = {}
): DataTableColumn<T> {
  return {
    id,
    header,
    align: "right",
    nowrap: true,
    className: "font-semibold tabular-nums",
    cell: (row) => formatRupiah(getValue(row)),
    ...extra,
  };
}

/* ---------------------------------------------------------------------------
 * Kelas statis (Tailwind harus melihat string utuh)
 * ------------------------------------------------------------------------- */

const HIDE_CELL: Record<Breakpoint, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
  "2xl": "hidden 2xl:table-cell",
};
const HIDE_STACK: Record<Breakpoint, string> = {
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
  "2xl": "2xl:hidden",
};

/** Jarak scroll (px) sampai bayangan header mencapai kekuatan penuh. */
const SHADOW_RAMP_PX = 24;

/** Lama (ms) scrollbar tetap terlihat setelah scroll berhenti. */
const SCROLLBAR_HIDE_DELAY = 900;

/**
 * Scrollbar kustom untuk mode scrollInside (Chrome/Edge/Safari).
 * "Tombol" transparan di ujung atas scrollbar setinggi header (`--thead-h`)
 * mendorong track + thumb supaya mulai tepat di bawah header kolom.
 *
 * Thumb transparan secara default (scrollbar kustom tidak bisa auto-hide sendiri),
 * lalu terlihat saat kursor di atas area tabel atau saat sedang di-scroll
 * (atribut `data-scrolling` dipasang oleh handler scroll).
 * Firefox mengabaikan aturan ini dan memakai scrollbar bawaan (tidak ada yang rusak).
 */
const SCROLL_INSIDE_CLASS = [
  "min-h-0 flex-1 overflow-auto overscroll-contain",
  "[&::-webkit-scrollbar]:w-2.5",
  "[&::-webkit-scrollbar-track]:bg-transparent",
  "[&::-webkit-scrollbar-thumb]:rounded-full",
  "[&::-webkit-scrollbar-thumb]:bg-transparent",
  "[&:hover::-webkit-scrollbar-thumb]:bg-app-muted/40",
  "[&[data-scrolling]::-webkit-scrollbar-thumb]:bg-app-muted/40",
  "[&::-webkit-scrollbar-thumb:hover]:!bg-app-muted/60",
  "[&::-webkit-scrollbar-button:start:decrement]:block",
  "[&::-webkit-scrollbar-button:start:decrement]:h-[var(--thead-h)]",
  "[&::-webkit-scrollbar-button:start:decrement]:w-2.5",
  "[&::-webkit-scrollbar-button:start:decrement]:bg-transparent",
  "[&::-webkit-scrollbar-button:end:increment]:hidden",
].join(" ");

/* ---------------------------------------------------------------------------
 * State: loading, empty, error
 * ------------------------------------------------------------------------- */

function DataTableEmpty({
  title = "Data tidak ditemukan",
  description,
}: {
  title?: string;
  description?: string;
}) {
  return <Empty title={title} description={description} />;
}

function DataTableError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="space-y-3 py-8">
      <Empty title={message} />
      {onRetry && (
        <div className="flex justify-center">
          <Button type="button" variant="outline" onClick={onRetry}>
            Coba lagi
          </Button>
        </div>
      )}
    </div>
  );
}

function LoadingRows<T>({
  columns,
  rows,
}: {
  columns: DataTableColumn<T>[];
  rows: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <TableRow key={r} aria-hidden="true" className="hover:bg-transparent">
          {columns.map((c) => (
            <TableCell
              key={c.id}
              className={cn(c.hideBelow && HIDE_CELL[c.hideBelow], c.className)}
            >
              <div
                className={cn(
                  "h-4 animate-pulse rounded bg-app-surface-2",
                  c.align === "right" ? "ml-auto w-16" : "w-3/4"
                )}
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/* ---------------------------------------------------------------------------
 * Baris
 * ------------------------------------------------------------------------- */

function DataTableRow<T>({
  row,
  index,
  columns,
  onClick,
  expanded,
  stickyTop,
}: {
  row: T;
  index: number;
  columns: DataTableColumn<T>[];
  onClick?: (row: T) => void;
  /** undefined = baris ini tidak punya dropdown. */
  expanded?: boolean;
  /** Diisi (px) saat baris terbuka harus menempel di bawah header. */
  stickyTop?: number;
}) {
  // Kolom tersembunyi yang isinya ditumpuk. Isi null/false dilewati.
  const stacked = columns
    .filter((c) => c.hideBelow)
    .map((c) => ({
      col: c,
      node: c.mobileCell ? c.mobileCell(row) : c.cell(row, index),
    }))
    .filter(({ node }) => node !== null && node !== undefined && node !== false);

  const isSticky = Boolean(expanded) && stickyTop !== undefined;

  return (
    <TableRow
      onClick={onClick ? () => onClick(row) : undefined}
      aria-expanded={expanded}
      style={isSticky ? { position: "sticky", top: stickyTop } : undefined}
      className={cn(
        onClick && "cursor-pointer",
        // z-[4]: di atas baris biasa, di bawah masker header (z-[5]) dan <th> (z-10)
        isSticky && "z-[4]",
        expanded && !isSticky && "bg-app-border/20"
      )}
    >
      {columns.map((c, i) => (
        <TableCell
          key={c.id}
          align={c.align}
          style={c.width ? { width: c.width } : undefined}
          className={cn(
            c.hideBelow && HIDE_CELL[c.hideBelow],
            c.nowrap && "whitespace-nowrap",
            // Latar solid + tint di atasnya, supaya detail yang ter-scroll tidak
            // tembus di belakang baris sticky. Garis bawah lewat inset shadow
            // karena border-collapse menghilangkan border pada elemen sticky.
            isSticky &&
              "relative bg-app-bg shadow-[inset_0_-1px_0_0_rgba(0,0,0,0.08)] after:pointer-events-none after:absolute after:inset-0 after:bg-app-border/20 dark:shadow-[inset_0_-1px_0_0_rgba(255,255,255,0.1)]",
            c.className
          )}
        >
          {c.cell(row, index)}

          {/* Info sekunder: satu item per baris supaya susunannya selalu sama di semua baris.
              Pembungkus disembunyikan di 2xl (breakpoint kolom tersembunyi terbesar);
              tiap item menyembunyikan dirinya sendiri lewat HIDE_STACK. */}
          {i === 0 && stacked.length > 0 && (
            <div className="mt-0.5 flex flex-col gap-0.5 text-xs font-normal leading-tight text-app-muted 2xl:hidden">
              {stacked.map(({ col, node }) => (
                <div key={col.id} className={cn(HIDE_STACK[col.hideBelow!], "break-words")}>
                  {col.mobileLabel && <span>{col.mobileLabel} </span>}
                  {node}
                </div>
              ))}
            </div>
          )}
        </TableCell>
      ))}
    </TableRow>
  );
}

/* ---------------------------------------------------------------------------
 * DataTable
 * ------------------------------------------------------------------------- */

export function DataTable<T>({
  columns,
  data,
  getRowId,
  getRowGroupId,
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  search,
  onSearchChange,
  searchPlaceholder,
  searchTrailing,
  filters,
  filterValues,
  onFilterChange,
  paginated = true,
  defaultPageSize = 10,
  desktopPageSize = 10,
  pageSizeOptions,
  noun = "data",
  onRowClick,
  expandedRowId = null,
  renderExpanded,
  stickyHeader = true,
  fixedLayout = true,
  skeletonRows = 6,
  scrollInside = false,
  headerClassName = "bg-app-bg",
  className,
}: DataTableProps<T>) {
  const [page, setPage] = useState(1);
  const [userPageSize, setPageSize] = useState(defaultPageSize);

  // Desktop: jumlah baris dikunci (default 10) dan pilihan baris disembunyikan.
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const lockedPageSize = isDesktop && desktopPageSize ? desktopPageSize : null;
  const pageSize = lockedPageSize ?? userPageSize;

  // Jumlah kolom yang benar-benar tampil di lebar layar saat ini. Dipakai sebagai
  // colSpan baris detail: kalau colSpan lebih besar dari kolom yang tampil, mode
  // fixed layout membuat kolom "hantu" yang ikut berbagi lebar (kolom asli jadi sempit).
  const mdUp = useMediaQuery("(min-width: 768px)");
  const lgUp = useMediaQuery("(min-width: 1024px)");
  const xlUp = useMediaQuery("(min-width: 1280px)");
  const xxlUp = useMediaQuery("(min-width: 1536px)");
  const showAt: Record<Breakpoint, boolean> = {
    sm: isDesktop,
    md: mdUp,
    lg: lgUp,
    xl: xlUp,
    "2xl": xxlUp,
  };
  const visibleColCount = Math.max(
    1,
    columns.filter((c) => !c.hideBelow || showAt[c.hideBelow]).length
  );

  // Mode scrollInside: ukur tinggi <thead> (supaya scrollbar mulai di bawah header),
  // lebar scrollbar (supaya bayangan tidak menimpa scrollbar), dan lacak apakah
  // isi sudah ter-scroll (untuk bayangan di bawah header).
  const scrollRef = useRef<HTMLDivElement>(null);
  const [theadH, setTheadH] = useState(0);
  const [scrollbarW, setScrollbarW] = useState(0);
  // 0..1: seberapa kuat bayangan header, naik halus mengikuti jarak scroll.
  const [shadow, setShadow] = useState(0);
  // Timer untuk menyembunyikan scrollbar lagi setelah scroll berhenti.
  const scrollbarTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (scrollbarTimer.current) clearTimeout(scrollbarTimer.current);
    },
    []
  );

  function handleScroll(e: UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    setShadow(Math.min(el.scrollTop / SHADOW_RAMP_PX, 1));

    // Tampilkan scrollbar selama scroll, sembunyikan lagi setelah berhenti.
    // Lewat atribut DOM langsung (bukan state) supaya tidak menambah render.
    el.setAttribute("data-scrolling", "");
    if (scrollbarTimer.current) clearTimeout(scrollbarTimer.current);
    scrollbarTimer.current = setTimeout(() => {
      el.removeAttribute("data-scrolling");
    }, SCROLLBAR_HIDE_DELAY);
  }

  // Cegah duplikasi: pertahankan kemunculan pertama setiap id.
  const rows = useMemo(() => {
    const seen = new Set<string | number>();
    return data.filter((r) => {
      const id = getRowId(r);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [data, getRowId]);

  // Pengelompokan (opsional): baris berurutan dengan id kelompok sama jadi satu unit
  // pagination, sehingga induk dan variannya tidak terpisah antar halaman.
  const groupedRows = useMemo<T[][] | null>(() => {
    if (!getRowGroupId) return null;
    const out: T[][] = [];
    let last: string | number | undefined;
    for (const r of rows) {
      const gid = getRowGroupId(r);
      if (out.length > 0 && gid === last) out[out.length - 1].push(r);
      else out.push([r]);
      last = gid;
    }
    return out;
  }, [rows, getRowGroupId]);

  // Satuan pagination: kelompok (jika ada) atau baris.
  const totalItems = groupedRows ? groupedRows.length : rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(page, totalPages);

  // Kembali ke halaman pertama setiap pencarian / filter berubah.
  const resetSignature = `${search ?? ""}|${JSON.stringify(filterValues ?? {})}`;
  useEffect(() => {
    setPage(1);
  }, [resetSignature]);

  // Jaga halaman tetap valid saat jumlah data menyusut.
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  // Saat baris dibuka dari luar (mis. dari tab lain), pindah ke halaman yang memuatnya.
  // Sengaja hanya bergantung pada expandedRowId: kalau pengguna pindah halaman
  // sendiri, dropdown tidak menarik tampilan kembali.
  // Dideklarasikan setelah efek reset di atas supaya hasilnya yang dipakai.
  useEffect(() => {
    if (expandedRowId === null || expandedRowId === undefined || !paginated) return;
    const idx = groupedRows
      ? groupedRows.findIndex((g) => g.some((r) => getRowId(r) === expandedRowId))
      : rows.findIndex((r) => getRowId(r) === expandedRowId);
    if (idx >= 0) setPage(Math.floor(idx / pageSize) + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedRowId]);

  const visible = useMemo(() => {
    if (!paginated) return rows;
    const start = (currentPage - 1) * pageSize;
    return groupedRows
      ? groupedRows.slice(start, start + pageSize).flat()
      : rows.slice(start, start + pageSize);
  }, [rows, groupedRows, paginated, currentPage, pageSize]);

  const hasRows = rows.length > 0;

  useEffect(() => {
    if (!scrollInside) return;
    const el = scrollRef.current;
    const head = el?.querySelector("thead");
    if (!el || !head) return;
    const measure = () => {
      setTheadH(head.getBoundingClientRect().height);
      setScrollbarW(el.offsetWidth - el.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(head);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollInside, hasRows, columns.length]);

  // Reset status scroll saat halaman berganti / data berubah (scrollTop kembali ke atas).
  useEffect(() => {
    if (!scrollInside) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = 0;
      setShadow(0);
    }
  }, [scrollInside, currentPage, pageSize]);

  const initialLoading = loading && rows.length === 0;
  const showToolbar =
    Boolean(onSearchChange) || Boolean(filters && filters.length && onFilterChange);

  function changePageSize(size: number) {
    setPageSize(size);
    setPage(1);
  }

  return (
    <div
      className={cn(
        scrollInside ? "flex h-full min-h-0 flex-col gap-3" : "space-y-3",
        className
      )}
    >
      {showToolbar && (
        <div className={scrollInside ? "shrink-0" : undefined}>
          <DataTableToolbar
            filters={filters}
            values={filterValues}
            onChange={onFilterChange}
            search={search}
            onSearchChange={onSearchChange}
            searchPlaceholder={searchPlaceholder}
            searchTrailing={searchTrailing}
          />
        </div>
      )}

      {error && rows.length === 0 ? (
        <DataTableError message={error} onRetry={onRetry} />
      ) : !loading && rows.length === 0 ? (
        <DataTableEmpty title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          {/* Pembungkus area scroll. Di mode scrollInside ia mengisi sisa tinggi (flex-1 + min-h-0)
              dan menjadi acuan posisi bayangan header. */}
          <div
            className={
              scrollInside
                ? cn(
                    "relative flex min-h-0 flex-1 flex-col",
                    // Mobile: Pagination diturunkan (translate-y) mendekati bottom nav, jadi
                    // area scroll diperpanjang sebesar itu (margin negatif) supaya tidak ada
                    // celah kosong antara baris terakhir dan footer pagination.
                    paginated && "-mb-6 sm:mb-0"
                  )
                : undefined
            }
          >
            {/* Area scroll: hanya aktif di mode scrollInside. */}
            <div
              ref={scrollRef}
              onScroll={scrollInside ? handleScroll : undefined}
              style={
                scrollInside
                  ? ({ "--thead-h": `${theadH}px` } as CSSProperties)
                  : undefined
              }
              className={scrollInside ? SCROLL_INSIDE_CLASS : undefined}
            >
              <Table
                density="comfortable"
                stickyHeader={stickyHeader}
                fixedLayout={fixedLayout}
              >
                <TableHeader className={scrollInside ? "!top-0" : undefined}>
                  <TableRow className="hover:bg-transparent">
                    {columns.map((c) => (
                      <TableHead
                        key={c.id}
                        align={c.align}
                        style={c.width ? { width: c.width } : undefined}
                        className={cn(
                          headerClassName,
                          // Di area scroll sendiri, header menempel di puncak area itu (top-0),
                          // bukan di bawah header aplikasi seperti saat scroll di level halaman.
                          scrollInside && "!top-0 z-10",
                          c.hideBelow && HIDE_CELL[c.hideBelow],
                          c.nowrap && "whitespace-nowrap",
                          c.headerClassName
                        )}
                      >
                        {c.header}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>

                {initialLoading ? (
                  <TableBody aria-busy={loading}>
                    <LoadingRows columns={columns} rows={skeletonRows} />
                  </TableBody>
                ) : (
                  visible.map((row, i) => {
                    const id = getRowId(row);
                    const expanded =
                      Boolean(renderExpanded) &&
                      expandedRowId !== null &&
                      expandedRowId !== undefined &&
                      expandedRowId === id;
                    return (
                      // Satu <tbody> per baris + detailnya: sticky hanya berlaku
                      // selama detail ini masih terlihat, lalu terdorong keluar.
                      <TableBody key={id} aria-busy={loading}>
                        <DataTableRow
                          row={row}
                          index={i}
                          columns={columns}
                          onClick={onRowClick}
                          expanded={renderExpanded ? expanded : undefined}
                          stickyTop={scrollInside ? theadH : undefined}
                        />
                        {expanded && renderExpanded && (
                          <TableRow className="bg-app-border/10 hover:bg-app-border/10">
                            <TableCell colSpan={visibleColCount} className="align-top">
                              {renderExpanded(row)}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    );
                  })
                )}
              </Table>
            </div>

            {/* Masker latar header: pita solid setinggi header tepat di belakang <th>.
                Menutup baris yang ter-scroll supaya teksnya tidak "mengintip" di antara
                teks header dan garis bawah header. z-[5] ada di bawah <th> (z-10) dan di atas
                baris tabel; pointer-events-none supaya scroll & klik tidak terhalang. */}
            {scrollInside && theadH > 0 && (
              <div
                aria-hidden="true"
                style={{ height: theadH, right: scrollbarW }}
                className={cn("pointer-events-none absolute left-0 top-0 z-[5]", headerClassName)}
              />
            )}

            {/* Border bawah header + bayangan: muncul halus saat isi tabel ter-scroll.
                Elemen terpisah (bukan border/box-shadow di <th>) karena border sel pada
                tabel `border-collapse` ikut ter-scroll dan tidak ikut menempel (sticky).
                Garis 1px menempel persis di tepi bawah header, bayangan jatuh tepat di bawahnya. */}
            {scrollInside && (
              <div
                aria-hidden="true"
                style={{
                  top: Math.max(theadH - 1, 0),
                  right: scrollbarW,
                  opacity: shadow,
                }}
                className="pointer-events-none absolute left-0 z-20"
              >
                {/* Satu garis 1px yang membawa bayangannya sendiri: bayangan memudar alami
                    ke bawah, tanpa pita abu-abu setinggi beberapa piksel. */}
                <div className="h-px bg-black/10 shadow-[0_4px_6px_-3px_rgba(0,0,0,0.15)] dark:bg-white/10 dark:shadow-[0_4px_6px_-3px_rgba(0,0,0,0.5)]" />
              </div>
            )}
          </div>

          {!initialLoading && paginated && totalItems > 0 && (
            <div className={scrollInside ? "shrink-0" : undefined}>
              <Pagination
                page={currentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                pageSize={pageSize}
                pageSizeOptions={pageSizeOptions}
                onPageSizeChange={lockedPageSize ? undefined : changePageSize}
                onChange={setPage}
                noun={noun}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}