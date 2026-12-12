import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Footer tabel: informasi jumlah baris, pilihan jumlah baris per halaman,
 * dan navigasi halaman bernomor `‹ 1 2 3 … 9 ›`.
 *
 * Responsif:
 * - Mobile (< sm): satu baris ringkas `1–10 dari 11 ........ ‹ 1/2 ›`, tanpa
 *   dropdown baris per halaman. Info jumlah data otomatis dipotong (truncate)
 *   kalau layar sangat sempit.
 * - Desktop (sm ke atas): satu baris, tombol nomor halaman dengan elipsis.
 *
 * Dropdown "baris per halaman" adalah listbox kustom (bukan <select> bawaan
 * browser) yang terbuka ke atas, bisa dipakai dengan keyboard, dan tampil sama
 * di semua perangkat.
 *
 * Komponen ini murni presentasional. Pemotongan data dan penyimpanan halaman
 * aktif dilakukan oleh `DataTable`. Props sama dengan versi sebelumnya.
 */

export const DEFAULT_PAGE_SIZE = 10;
const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export interface PaginationProps {
  /** Halaman aktif, dimulai dari 1. */
  page: number;
  totalPages: number;
  /** Jumlah seluruh data (bukan hanya yang tampil). */
  totalItems: number;
  /** Jumlah baris per halaman. Default 10. */
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  /** Kata benda untuk teks jumlah data, mis. "pelanggan". */
  noun?: string;
  onChange: (page: number) => void;
  className?: string;
}

type PageItem = number | "start-ellipsis" | "end-ellipsis";

/**
 * Susun daftar halaman: selalu tampilkan halaman pertama & terakhir,
 * halaman aktif beserta tetangganya, dan elipsis untuk celah.
 * Contoh (aktif 6 dari 12): 1 … 5 6 7 … 12
 */
function buildPages(current: number, total: number): PageItem[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  // Selalu 7 slot supaya lebar navigasi tidak melompat saat pindah halaman.
  let from: number;
  let to: number;
  if (current <= 4) {
    from = 2;
    to = 5;
  } else if (current >= total - 3) {
    from = total - 4;
    to = total - 1;
  } else {
    from = current - 1;
    to = current + 1;
  }

  const items: PageItem[] = [1];
  if (from > 2) items.push("start-ellipsis");
  for (let p = from; p <= to; p++) items.push(p);
  if (to < total - 1) items.push("end-ellipsis");
  items.push(total);
  return items;
}

const focusRing =
  "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg focus-visible:outline-none";

const navButton = cn(
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-app-muted transition-colors",
  "hover:bg-app-subtle hover:text-app-text active:scale-95",
  "disabled:pointer-events-none disabled:opacity-30",
  focusRing
);

/* ---------------------------------------------------------------------------
 * Dropdown baris per halaman (listbox kustom, terbuka ke atas)
 * ------------------------------------------------------------------------- */

function PageSizeSelect({
  value,
  options,
  onChange,
}: {
  value: number;
  options: number[];
  onChange: (size: number) => void;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selectedIndex = Math.max(options.indexOf(value), 0);

  function openList() {
    setActive(selectedIndex);
    setOpen(true);
  }

  function closeList(returnFocus = false) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function choose(index: number) {
    const size = options[index];
    if (size !== undefined && size !== value) onChange(size);
    closeList(true);
  }

  // Tutup saat klik / sentuh di luar dropdown.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) openList();
        else setActive((i) => Math.min(i + 1, options.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) openList();
        else setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        if (open) {
          e.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (open) {
          e.preventDefault();
          setActive(options.length - 1);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) choose(active);
        else openList();
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          closeList(true);
        }
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-label="Jumlah baris per halaman"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${uid}-opt-${active}` : undefined}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          "inline-flex h-9 min-w-[4.25rem] shrink-0 items-center justify-between gap-1.5 rounded-full border bg-app-surface pl-3.5 pr-2.5 sm:min-w-[4.75rem] sm:gap-2 sm:pl-4 sm:pr-3",
          "text-sm font-medium text-app-text tabular-nums transition-colors",
          open ? "border-app-muted/60" : "border-app-border hover:border-app-muted/50",
          focusRing
        )}
      >
        <span>{value}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-4 w-4 text-app-muted transition-transform duration-150",
            open && "rotate-180"
          )}
        />
      </button>

      {/* Daftar pilihan: terbuka ke atas karena footer ada di dasar tabel / layar. */}
      <ul
        id={listId}
        role="listbox"
        aria-label="Jumlah baris per halaman"
        className={cn(
          "absolute bottom-full left-0 z-30 mb-2 min-w-full origin-bottom-left rounded-2xl border border-app-border bg-app-surface p-1",
          "shadow-[0_10px_30px_-8px_rgba(0,0,0,0.25)] transition duration-150",
          open
            ? "visible translate-y-0 scale-100 opacity-100"
            : "invisible translate-y-1 scale-95 opacity-0"
        )}
      >
        {options.map((size, i) => {
          const selected = size === value;
          return (
            <li
              key={size}
              id={`${uid}-opt-${i}`}
              role="option"
              aria-selected={selected}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(i)}
              className={cn(
                "flex h-10 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-sm tabular-nums sm:h-9",
                i === active ? "bg-app-subtle" : "bg-transparent",
                selected ? "font-semibold text-app-text" : "text-app-muted"
              )}
            >
              <span>{size}</span>
              <Check
                aria-hidden="true"
                className={cn("h-4 w-4", selected ? "opacity-100" : "opacity-0")}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Pagination
 * ------------------------------------------------------------------------- */

export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  onPageSizeChange,
  noun = "data",
  onChange,
  className,
}: PaginationProps) {
  const pages = Math.max(totalPages, 1);
  const currentPage = Math.min(Math.max(page, 1), pages);
  const from = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, totalItems);
  const items = buildPages(currentPage, pages);

  return (
    <div
      className={cn(
        "flex items-center gap-2 pt-2 text-sm text-app-muted",
        // Mobile: info di kiri & navigasi di kanan, bagian tengah kosong, jadi tombol Quick
        // Action (menonjol di tengah bottom nav) tidak bertabrakan. Baris dibuat pendek
        // (tombol 36px) dan diturunkan sedikit (translate-y-3.5) supaya sejajar dengan
        // tonjolan tombol Quick Action, tapi tetap ada jarak ~14px di atas bottom nav.
        // Sesuaikan `translate-y-3.5` kalau jarak bawah halaman induk berubah.
        "translate-y-3.5 pb-0 sm:translate-y-0",
        "sm:justify-between sm:gap-x-6 sm:pb-0 sm:pt-4",
        className
      )}
    >
      {/* Info jumlah data: mobile ringkas "1–10 dari 11", desktop lengkap */}
      <p className="mr-auto min-w-0 truncate tabular-nums">
        <span className="sm:hidden">
          <span className="font-medium text-app-text">{from}–{to}</span> dari{" "}
          <span className="font-medium text-app-text">{totalItems}</span>
        </span>
        <span className="hidden sm:inline">
          Menampilkan <span className="font-medium text-app-text">{from}–{to}</span> dari{" "}
          <span className="font-medium text-app-text">{totalItems}</span> {noun}
        </span>
      </p>

      {/* Di mobile pembungkus ini "melebur" (contents) supaya dropdown dan navigasi
          sejajar satu baris dengan info jumlah data. */}
      <div className="contents sm:flex sm:items-center sm:justify-end sm:gap-4">
        {/* Baris per halaman */}
        {onPageSizeChange && (
          <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap sm:flex">
            <span className="hidden sm:inline">Baris per halaman</span>
            <PageSizeSelect
              value={pageSize}
              options={pageSizeOptions}
              onChange={onPageSizeChange}
            />
          </div>
        )}

        {/* Navigasi halaman */}
        {pages > 1 && (
          <nav aria-label="Navigasi halaman" className="flex shrink-0 items-center sm:gap-1">
            <button
              type="button"
              aria-label="Halaman sebelumnya"
              disabled={currentPage <= 1}
              onClick={() => onChange(currentPage - 1)}
              className={navButton}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {/* Mobile: ringkas */}
            <span
              className="min-w-[2.75rem] text-center text-sm tabular-nums sm:hidden"
              aria-live="polite"
            >
              <span className="font-medium text-app-text">{currentPage}</span> / {pages}
            </span>

            {/* Desktop: nomor halaman */}
            <ul className="hidden items-center gap-1 sm:flex">
              {items.map((item) =>
                typeof item === "number" ? (
                  <li key={item}>
                    <button
                      type="button"
                      aria-label={`Halaman ${item}`}
                      aria-current={item === currentPage ? "page" : undefined}
                      onClick={() => item !== currentPage && onChange(item)}
                      className={cn(
                        "inline-flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm tabular-nums transition-colors",
                        focusRing,
                        item === currentPage
                          ? "bg-app-text font-semibold text-app-bg"
                          : "text-app-muted hover:bg-app-subtle hover:text-app-text active:scale-95"
                      )}
                    >
                      {item}
                    </button>
                  </li>
                ) : (
                  <li
                    key={item}
                    aria-hidden="true"
                    className="inline-flex h-9 w-7 items-center justify-center text-app-muted/70"
                  >
                    …
                  </li>
                )
              )}
            </ul>

            <button
              type="button"
              aria-label="Halaman berikutnya"
              disabled={currentPage >= pages}
              onClick={() => onChange(currentPage + 1)}
              className={navButton}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}