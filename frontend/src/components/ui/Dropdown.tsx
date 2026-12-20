import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";

export type DropdownSize = "sm" | "md" | "lg";
export type DropdownVariant = "default" | "underline";

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

const sizeClasses: Record<DropdownSize, string> = {
  sm: "h-9 text-sm",
  md: "h-10 text-sm",
  lg: "h-11 text-base",
};

export interface DropdownProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  variant?: DropdownVariant;
  inputSize?: DropdownSize;
  invalid?: boolean;
  disabled?: boolean;
  /** Tampilkan kolom cari di dalam daftar. */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  "aria-label"?: string;
}

export function Dropdown({
  id,
  value,
  onChange,
  options,
  placeholder = "Pilih...",
  variant = "default",
  inputSize = "md",
  invalid = false,
  disabled = false,
  searchable = false,
  searchPlaceholder = "Cari...",
  emptyText = "Tidak ada hasil",
  className,
  "aria-label": ariaLabel,
}: DropdownProps) {
  const uid = useId();
  const listId = `${uid}-list`;
  const optionId = (i: number) => `${uid}-opt-${i}`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const isUnderline = variant === "underline";
  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.description ?? "").toLowerCase().includes(q)
    );
  }, [options, query]);

  const firstEnabled = (list: DropdownOption[]) =>
    list.findIndex((o) => !o.disabled);

  const openMenu = () => {
    if (disabled) return;
    setQuery("");
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIdx(idx >= 0 ? idx : firstEnabled(options));
    setOpen(true);
  };

  const closeMenu = (refocus = false) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  };

  const choose = (opt: DropdownOption | undefined) => {
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  // Geser pilihan aktif ke opsi berikutnya yang tidak disabled
  const move = (dir: 1 | -1) => {
    if (filtered.length === 0) return;
    let i = activeIdx;
    for (let step = 0; step < filtered.length; step++) {
      i = (i + dir + filtered.length) % filtered.length;
      if (!filtered[i].disabled) {
        setActiveIdx(i);
        return;
      }
    }
  };

  // Tutup saat klik di luar
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) closeMenu();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Fokus ke kolom cari saat dibuka
  useEffect(() => {
    if (open && searchable) searchRef.current?.focus({ preventScroll: true });
  }, [open, searchable]);

  // Hasil cari berubah -> sorot opsi pertama
  useEffect(() => {
    if (open && query) setActiveIdx(firstEnabled(filtered));
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  // Jaga opsi aktif tetap terlihat
  useEffect(() => {
    if (!open || activeIdx < 0) return;
    const list = listRef.current;
    const option = list?.children[activeIdx] as HTMLElement | undefined;
    if (!list || !option) return;
    const listRect = list.getBoundingClientRect();
    const optionRect = option.getBoundingClientRect();
    if (optionRect.top < listRect.top) list.scrollTop -= listRect.top - optionRect.top;
    else if (optionRect.bottom > listRect.bottom) list.scrollTop += optionRect.bottom - listRect.bottom;
  }, [open, activeIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "Home":
        e.preventDefault();
        setActiveIdx(firstEnabled(filtered));
        break;
      case "End": {
        e.preventDefault();
        const last = [...filtered].reverse().findIndex((o) => !o.disabled);
        if (last >= 0) setActiveIdx(filtered.length - 1 - last);
        break;
      }
      case "Enter":
        e.preventDefault();
        choose(filtered[activeIdx]);
        break;
      case " ":
        // Spasi memilih hanya kalau tidak sedang mengetik di kolom cari
        if (!searchable) {
          e.preventDefault();
          choose(filtered[activeIdx]);
        }
        break;
      case "Escape":
        e.preventDefault();
        closeMenu(true);
        break;
      case "Tab":
        closeMenu();
        break;
    }
  };

  const activeDescendant =
    open && activeIdx >= 0 ? optionId(activeIdx) : undefined;

  return (
    <div
      ref={rootRef}
      onKeyDown={onKeyDown}
      className={cn("relative w-full", className)}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-activedescendant={searchable ? undefined : activeDescendant}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        className={cn(
          "flex w-full items-center justify-between gap-2 bg-transparent text-left text-app-text",
          "transition-colors duration-200 focus:outline-none focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-60",
          sizeClasses[inputSize],
          isUnderline
            ? "rounded-none border-0 border-b border-app-border px-0 focus:border-app-text"
            : "rounded-lg border border-app-border px-3 focus:border-app-text",
          open && "border-app-text",
          invalid && "border-danger focus:border-danger"
        )}
      >
        <span className={cn("truncate", !selected && "text-app-muted/70")}>
          {selected ? selected.label : placeholder}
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
        <div
          className={cn(
            "absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl",
            "border border-app-border bg-app-surface shadow-lg"
          )}
        >
          {searchable && (
            <div className="flex items-center gap-2 border-b border-app-border px-3">
              <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-app-muted" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Cari opsi"
                aria-controls={listId}
                aria-activedescendant={activeDescendant}
                className="h-10 w-full bg-transparent text-sm text-app-text outline-none placeholder:text-app-muted/70"
              />
            </div>
          )}

          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            className="max-h-60 overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-center text-sm text-app-muted">
                {emptyText}
              </li>
            ) : (
              filtered.map((o, i) => {
                const isSelected = o.value === value;
                const isActive = i === activeIdx;
                return (
                  <li
                    key={o.value}
                    id={optionId(i)}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={o.disabled || undefined}
                    onMouseEnter={() => !o.disabled && setActiveIdx(i)}
                    onClick={() => choose(o)}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm",
                      isActive && "bg-app-border/40",
                      isSelected && "font-semibold",
                      o.disabled && "cursor-not-allowed opacity-50"
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{o.label}</span>
                      {o.description && (
                        <span className="block truncate text-xs font-normal text-app-muted">
                          {o.description}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                    )}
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