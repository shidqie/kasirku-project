// src/features/pelanggan/components/PelangganActions.tsx
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";
import type { PelangganRow } from "@/features/pelanggan/types";
import {
  DeleteButton,
  EditButton,
  WhatsAppButton,
} from "@/components/ui/AppButtons";

type PelangganActionsProps = {
  pelanggan: PelangganRow;
  onEdit: (p: PelangganRow) => void;
  onDelete: (p: PelangganRow) => void;
};

// "+62 812-3456" / "0812 3456" -> "628123456"
function toWaNumber(raw?: string | null) {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

const MENU_W = 148; // lebar menu (px)
const GAP = 4; // jarak tombol ke menu
const EDGE = 8; // jarak minimal menu ke tepi layar

export function PelangganActions({
  pelanggan,
  onEdit,
  onDelete,
}: PelangganActionsProps) {
  const wa = toWaNumber(pelanggan.telepon);

  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const openWhatsApp = () => {
    if (!wa) return;
    window.open(
      `https://wa.me/${wa}?text=${encodeURIComponent(`Halo ${pelanggan.nama}`)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const close = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  // posisi menu: rata kanan tombol, balik ke atas kalau mentok bawah layar
  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const h = menuRef.current.offsetHeight;

    const left = Math.min(
      Math.max(EDGE, r.right - MENU_W),
      window.innerWidth - MENU_W - EDGE
    );
    const below = r.bottom + GAP;
    const top =
      below + h > window.innerHeight - EDGE
        ? Math.max(EDGE, r.top - h - GAP)
        : below;

    setPos({ top, left });
  }, [open]);

  // tutup saat klik di luar, Escape, scroll, atau resize
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) {
        return;
      }
      close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();

    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, close]);

  return (
    <>
      {/* Desktop / tablet: tiga ikon langsung tampil */}
      <div className="hidden items-center justify-center gap-1 whitespace-nowrap sm:flex">
        <WhatsAppButton
          size="sm"
          variant="ghost"
          iconOnly
          className="shrink-0"
          disabled={!wa}
          onClick={openWhatsApp}
        />
        <EditButton
          size="sm"
          variant="ghost"
          iconOnly
          className="shrink-0"
          onClick={() => onEdit(pelanggan)}
        />
        <DeleteButton
          size="sm"
          variant="ghost"
          iconOnly
          className="shrink-0"
          onClick={() => onDelete(pelanggan)}
        />
      </div>

      {/* HP: satu tombol titik tiga + dropdown */}
      <div className="flex justify-center sm:hidden">
        <button
          ref={triggerRef}
          type="button"
          title="Aksi"
          aria-label="Aksi"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => (open ? close() : setOpen(true))}
          className="rounded-md p-1.5 text-gray-500 outline-none transition-colors hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 active:bg-gray-200 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {open &&
          createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{
                position: "fixed",
                top: pos?.top ?? 0,
                left: pos?.left ?? 0,
                width: MENU_W,
                visibility: pos ? "visible" : "hidden", // sembunyikan saat mengukur
              }}
              className="z-[100] flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white py-0.5 shadow-lg dark:border-white/10 dark:bg-neutral-900"
            >
              <WhatsAppButton
                role="menuitem"
                variant="menu"
                size="sm"
                disabled={!wa}
                onClick={run(openWhatsApp)}
              >
                WhatsApp
              </WhatsAppButton>

              <EditButton
                role="menuitem"
                variant="menu"
                size="sm"
                onClick={run(() => onEdit(pelanggan))}
              />

              <DeleteButton
                role="menuitem"
                variant="menuDanger"
                size="sm"
                onClick={run(() => onDelete(pelanggan))}
              />
            </div>,
            document.body
          )}
      </div>
    </>
  );
}