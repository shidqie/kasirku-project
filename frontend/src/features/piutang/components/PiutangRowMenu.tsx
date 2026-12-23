import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, MoreVertical, Wallet } from "lucide-react";

interface PiutangRowMenuProps {
  onViewDetail: () => void;
  canPayAll: boolean;
  onPayAll: () => void;
}

const MENU_WIDTH = 200;
const GAP = 4;
const EDGE = 8;

type Pos = { top?: number; bottom?: number; left: number };

/**
 * Menu aksi per baris.
 * Menu dirender di document.body dengan posisi fixed, jadi tidak ikut terpotong
 * oleh area tabel yang scroll atau tertutup footer pagination. Kalau ruang di
 * bawah tombol kurang, menu otomatis membuka ke atas.
 */
export function PiutangRowMenu({ onViewDetail, canPayAll, onPayAll }: PiutangRowMenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const r = trigger.getBoundingClientRect();
    const menuH = menuRef.current?.offsetHeight ?? 96;

    // Rata kanan dengan tombol, tetap di dalam layar.
    const left = Math.min(
      Math.max(EDGE, r.right - MENU_WIDTH),
      window.innerWidth - MENU_WIDTH - EDGE
    );

    const spaceBelow = window.innerHeight - r.bottom - EDGE;
    const spaceAbove = r.top - EDGE;
    if (spaceBelow >= menuH + GAP || spaceBelow >= spaceAbove) {
      setPos({ top: r.bottom + GAP, left });
    } else {
      setPos({ bottom: window.innerHeight - r.top + GAP, left });
    }
  }, []);

  // Hitung posisi sebelum browser menggambar, supaya menu tidak berkedip.
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    // Tabel di-scroll atau layar berubah ukuran: tutup saja, paling aman.
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, close]);

  const run = (fn: () => void) => {
    close();
    fn();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Aksi"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-muted hover:bg-app-border/40 hover:text-app-text"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              width: MENU_WIDTH,
              left: pos?.left ?? 0,
              top: pos?.top,
              bottom: pos?.bottom,
              // Sembunyikan sampai posisi dihitung, supaya tidak muncul di pojok.
              visibility: pos ? "visible" : "hidden",
            }}
            // z di atas bottom navigation dan drawer
            className="z-[70] overflow-hidden rounded-xl border border-app-border bg-app-surface py-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => run(onViewDetail)}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm text-app-text hover:bg-app-border/40"
            >
              <Eye className="h-4 w-4 text-app-muted" />
              Lihat detail
            </button>
            {canPayAll && (
              <button
                type="button"
                role="menuitem"
                onClick={() => run(onPayAll)}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm text-app-text hover:bg-app-border/40"
              >
                <Wallet className="h-4 w-4 text-app-muted" />
                Bayar Kasbon
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}