import {
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FilterButton } from "@/components/ui/AppButtons";
import { Input } from "@/components/ui/Input";

/**
 * Toolbar tabel: pencarian + filter.
 *
 * Di desktop filter tampil sebagai chip dropdown; di mobile/tablet menjadi
 * satu tombol yang membuka bottom sheet. Nilai filter dikelola pemanggil
 * (controlled) supaya bisa digabung dengan data & pagination.
 *
 * Ukuran: compact di mobile (h-9), normal di desktop (lg:h-10).
 * Butuh `Input` dengan inputSize="responsive".
 */

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterConfig {
  /** Kunci unik, jadi key di objek `values`. */
  key: string;
  /** Label filter, contoh: "Status". */
  label: string;
  /** Icon opsional di sebelah kiri label. */
  icon?: ReactNode;
  options: FilterOption[];
}

export type FilterValues = Record<string, string>;

export interface DataTableToolbarProps {
  filters?: FilterConfig[];
  values?: FilterValues;
  onChange?: (values: FilterValues) => void;
  /** Kalau diisi, kolom pencarian ditampilkan. */
  search?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  /** Aksi di ujung kanan kolom pencarian (mis. tombol scan barcode). */
  searchTrailing?: ReactNode;
  className?: string;
}

const ALL: FilterOption = { value: "", label: "Semua" };

/* ---------- Util: tutup saat klik di luar / Esc ---------- */

function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, ref, close]);
}

/* ---------- Baris pilihan (dipakai menu desktop & sheet mobile) ---------- */

function OptionRow({
  label,
  active,
  muted,
  onClick,
  large,
}: {
  label: string;
  active: boolean;
  muted?: boolean;
  onClick: () => void;
  large?: boolean;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-6 whitespace-nowrap rounded-lg px-3 text-left text-sm outline-none transition-colors hover:bg-app-subtle focus-visible:bg-app-subtle ${
        large ? "py-2.5" : "py-2"
      } ${muted ? "text-app-muted" : "text-app-text"} ${active ? "font-medium" : ""}`}
    >
      {label}
      {active && <Check className="h-4 w-4 shrink-0" />}
    </button>
  );
}

/* ---------- Desktop (lg+): chip + menu dropdown ---------- */

function FilterDropdown({
  config,
  value,
  onSelect,
}: {
  config: FilterConfig;
  value: string;
  onSelect: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = config.options.find((o) => o.value === value);

  useDismiss(rootRef, open, () => setOpen(false));

  const pick = (v: string) => {
    onSelect(v);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-app-primary/15 ${
          selected || open
            ? "border-app-border bg-app-subtle text-app-text"
            : "border-app-border bg-transparent text-app-muted hover:bg-app-subtle hover:text-app-text"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {config.icon && <span className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{config.icon}</span>}
          <span className="truncate">{selected ? selected.label : config.label}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={config.label}
          className="absolute left-0 top-full z-30 mt-1.5 max-h-80 w-max min-w-full overflow-auto rounded-xl border border-app-border bg-app-elevated p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
        >
          <OptionRow label={ALL.label} muted active={!value} onClick={() => pick("")} />
          {config.options.map((o) => (
            <OptionRow
              key={o.value}
              label={o.label}
              active={o.value === value}
              onClick={() => pick(o.value)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Mobile & tablet (< lg): tombol icon + bottom sheet ---------- */

function FilterSheet({
  filters,
  values,
  setOne,
  reset,
  activeCount,
}: {
  filters: FilterConfig[];
  values: FilterValues;
  setOne: (key: string, v: string) => void;
  reset: () => void;
  activeCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const titleId = useId();
  const current = view ? filters.find((f) => f.key === view) : undefined;

  // Geser ke bawah untuk menutup
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startT: number; active: boolean } | null>(null);

  // Esc: kembali satu langkah, lalu tutup. Kunci scroll halaman saat terbuka.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (view) setView(null);
      else setOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, view]);

  const close = () => {
    setOpen(false);
    setView(null);
    setDragY(0);
    setDragging(false);
    dragRef.current = null;
  };

  // Drag dimulai dari handle/header. Pointer baru "ditangkap" setelah bergeser > 4px,
  // supaya ketukan biasa (tombol kembali, dll.) tetap berfungsi.
  const onDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragRef.current = { startY: e.clientY, startT: e.timeStamp, active: false };
  };

  const onDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (!d.active) {
      if (Math.abs(dy) <= 4) return;
      d.active = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDragY(Math.max(0, dy));
  };

  const onDragEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d?.active) return;
    setDragging(false);
    const dy = Math.max(0, e.clientY - d.startY);
    const velocity = dy / Math.max(e.timeStamp - d.startT, 1); // px per ms
    if (dy > 110 || (dy > 40 && velocity > 0.6)) close();
    else setDragY(0);
  };

  const onDragCancel = () => {
    dragRef.current = null;
    setDragging(false);
    setDragY(0);
  };

  return (
    <>
      {/* Tombol filter: AppButtons, tinggi tetap h-9 supaya sejajar dengan input.
          Badge ditaruh di luar tombol karena Button memakai overflow-hidden. */}
      <span className="relative inline-flex shrink-0">
        <FilterButton
          iconOnly
          responsive={false}
          size="sm"
          variant={activeCount > 0 ? "secondary" : "outline"}
          className="!h-8 !w-8 rounded-lg !p-0 sm:!h-9 sm:!w-9"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        />
        {activeCount > 0 && (
          <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-app-primary px-1 text-[10px] font-semibold leading-none text-app-primary-fg">
            {activeCount}
          </span>
        )}
      </span>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-end justify-center">
            {/* Backdrop: memudar mengikuti geseran */}
            <div
              aria-hidden="true"
              onClick={close}
              className="absolute inset-0 bg-black/40"
              style={{
                opacity: Math.max(0, 1 - dragY / 320),
                transition: dragging ? "none" : "opacity 200ms ease-out",
              }}
            />

            {/* Pembungkus animasi masuk (dipisah dari transform geser) */}
            <div className="relative w-full max-w-md animate-fade-up sm:mb-6">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="flex max-h-[80vh] w-full flex-col rounded-t-2xl border border-b-0 border-app-border bg-app-elevated shadow-2xl sm:rounded-2xl sm:border-b"
                style={{
                  paddingBottom: "env(safe-area-inset-bottom, 0px)",
                  transform: `translateY(${dragY}px)`,
                  transition: dragging ? "none" : "transform 200ms ease-out",
                }}
              >
                {/* Area geser: handle + header */}
                <div
                  onPointerDown={onDragStart}
                  onPointerMove={onDragMove}
                  onPointerUp={onDragEnd}
                  onPointerCancel={onDragCancel}
                  className="shrink-0 cursor-grab touch-none select-none active:cursor-grabbing"
                >
                  <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-app-border sm:hidden" />

                  <div className="flex h-11 items-center gap-1 px-2">
                    {current ? (
                      <button
                        type="button"
                        onClick={() => setView(null)}
                        aria-label="Kembali"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-muted outline-none transition-colors hover:bg-app-subtle hover:text-app-text"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                    ) : null}
                    <h2 id={titleId} className={`text-base font-semibold ${current ? "" : "px-2"}`}>
                      {current ? current.label : "Filter"}
                    </h2>
                  </div>
                </div>

                {/* Isi */}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
                  {current ? (
                    <div role="listbox" aria-label={current.label}>
                      {[ALL, ...current.options].map((o) => (
                        <OptionRow
                          key={o.value || "all"}
                          large
                          label={o.label}
                          muted={!o.value}
                          active={(values[current.key] ?? "") === o.value}
                          onClick={() => {
                            setOne(current.key, o.value);
                            setView(null);
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <ul>
                      {filters.map((f) => {
                        const sel = f.options.find((o) => o.value === (values[f.key] ?? ""));
                        return (
                          <li key={f.key}>
                            <button
                              type="button"
                              onClick={() => setView(f.key)}
                              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-app-subtle focus-visible:bg-app-subtle"
                            >
                              {f.icon && (
                                <span className="shrink-0 text-app-muted [&>svg]:h-4 [&>svg]:w-4">{f.icon}</span>
                              )}
                              <span className="flex-1 text-app-text">{f.label}</span>
                              <span
                                className={`max-w-[45%] truncate ${sel ? "font-medium text-app-text" : "text-app-muted"}`}
                              >
                                {sel ? sel.label : "Semua"}
                              </span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-app-muted" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Footer */}
                {!current && (
                  <div
                    className={`grid shrink-0 gap-2 border-t border-app-muted-border p-3 ${
                      activeCount > 0 ? "grid-cols-2" : ""
                    }`}
                  >
                    {activeCount > 0 && (
                      <Button variant="outline" onClick={reset}>
                        Reset
                      </Button>
                    )}
                    <Button variant="primary" onClick={close}>
                      Selesai
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

/* ---------- Bar filter ---------- */

export function DataTableToolbar({
  filters = [],
  values = {},
  onChange,
  search,
  onSearchChange,
  searchPlaceholder = "Cari…",
  searchTrailing,
  className,
}: DataTableToolbarProps) {
  const activeCount = filters.filter((f) => values[f.key]).length;

  const setOne = (key: string, v: string) => onChange?.({ ...values, [key]: v });
  const reset = () => onChange?.({});

  // Desktop: grid kolom sama lebar supaya search + semua filter sejajar dan simetris,
  // memenuhi lebar baris. Kolom "Reset" hanya ada saat ada filter aktif.
  const gridCols = [
    onSearchChange ? "minmax(0,1.5fr)" : null,
    filters.length > 0 ? `repeat(${filters.length}, minmax(0,1fr))` : null,
    activeCount > 0 ? "auto" : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={`flex items-center gap-2 lg:grid ${className ?? ""}`}
      style={{ gridTemplateColumns: gridCols }}
    >
      {onSearchChange && (
        <div className="min-w-0 flex-1">
          <Input
            type="text"
            inputSize="responsive"
            value={search ?? ""}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label="Cari"
            leadingIcon={<Search className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            trailingIcon={searchTrailing}
            className={searchTrailing ? "truncate pr-12" : "truncate"}
          />
        </div>
      )}

      {filters.length > 0 && (
        <>
          {/* < lg: satu tombol icon, filter ada di bottom sheet */}
          <div className="shrink-0 lg:hidden">
            <FilterSheet
              filters={filters}
              values={values}
              setOne={setOne}
              reset={reset}
              activeCount={activeCount}
            />
          </div>

          {/* >= lg: chip dropdown menjadi kolom grid langsung */}
          <div className="hidden lg:contents">
            {filters.map((f) => (
              <FilterDropdown
                key={f.key}
                config={f}
                value={values[f.key] ?? ""}
                onSelect={(v) => setOne(f.key, v)}
              />
            ))}

            {activeCount > 0 && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-10 items-center rounded-lg px-2.5 text-sm text-app-muted outline-none transition-colors hover:text-app-text focus-visible:ring-2 focus-visible:ring-app-primary/15"
              >
                Reset
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}