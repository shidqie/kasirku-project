import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import type { PelangganRow } from "@/features/pelanggan/types";
import { normalisasiTeleponKunci } from "@/features/pelanggan/schemas";
import { cn } from "@/lib/cn";

export interface CustomerSelectorProps {
  customers: PelangganRow[];
  value: string;
  onChange: (id: string) => void;
  /** Tampilkan aksi tambah pelanggan. Sembunyikan bila pengguna tidak berhak. */
  onAddNew?: () => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

function formatNomor(telepon: string | null | undefined): string {
  if (!telepon) return "";
  const digits = telepon.replace(/\D/g, "");
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  return digits;
}

export function CustomerSelector({
  customers,
  value,
  onChange,
  onAddNew,
  placeholder = "Pilih pelanggan",
  disabled = false,
  className,
  "aria-label": ariaLabel = "Pelanggan",
}: CustomerSelectorProps) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = customers.find((p) => p.id === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    const qPhone = normalisasiTeleponKunci(q);
    const qDigits = q.replace(/\D/g, "");
    return customers.filter((p) => {
      if (p.nama.toLowerCase().includes(q)) return true;
      if (!p.telepon) return false;
      if (qPhone && normalisasiTeleponKunci(p.telepon).includes(qPhone)) return true;
      return Boolean(qDigits) && p.telepon.replace(/\D/g, "").includes(qDigits);
    });
  }, [customers, query]);

  const openMenu = () => {
    if (disabled) return;
    setQuery("");
    setOpen(true);
  };

  const closeMenu = (refocus = false) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  };

  const choose = (id: string) => {
    onChange(id);
    closeMenu(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) closeMenu();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      closeMenu(true);
    }
  };

  return (
    <div ref={rootRef} onKeyDown={onKeyDown} className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-app-border bg-transparent px-3 text-left text-sm text-app-text",
          "transition-colors duration-200 focus:border-app-text focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-60",
          open && "border-app-text"
        )}
      >
        <span className={cn("truncate", !selected && "text-app-muted/70")}>
          {selected ? selected.nama : placeholder}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 text-app-muted transition-transform duration-200",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-app-border bg-app-surface shadow-lg">
          <div className="flex items-center gap-2 border-b border-app-border px-3">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-app-muted" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau nomor HP..."
              aria-label="Cari pelanggan berdasarkan nama atau nomor HP"
              aria-controls={listId}
              className="h-10 w-full bg-transparent text-sm text-app-text outline-none placeholder:text-app-muted/70"
            />
          </div>

          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto py-1">
            <li role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={!value}
                onClick={() => choose("")}
                className={cn(
                  "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-app-border/40 focus-visible:bg-app-border/40 focus-visible:outline-none",
                  !value && "font-semibold"
                )}
              >
                <span>Tanpa pelanggan</span>
                {!value && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
              </button>
            </li>

            {onAddNew && (
              <li className="px-1 py-1">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onAddNew();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium text-app-text transition-colors hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none"
                >
                  <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Tambah pelanggan baru
                </button>
              </li>
            )}

            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center">
                <p className="text-sm text-app-muted">Pelanggan tidak ditemukan</p>
                {onAddNew && (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onAddNew();
                    }}
                    className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-app-text hover:bg-app-subtle focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:outline-none"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    Tambahkan pelanggan baru
                  </button>
                )}
              </li>
            ) : (
              filtered.map((p) => {
                const isSelected = p.id === value;
                const nomor = formatNomor(p.telepon);
                return (
                  <li key={p.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => choose(p.id)}
                      className={cn(
                        "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-app-border/40 focus-visible:bg-app-border/40 focus-visible:outline-none",
                        isSelected && "font-semibold"
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{p.nama}</span>
                        {nomor && (
                          <span className="block truncate text-xs font-normal text-app-muted">
                            {nomor}
                          </span>
                        )}
                      </span>
                      {isSelected && (
                        <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
