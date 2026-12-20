import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type Side = "right" | "left";
type Size = "sm" | "md" | "lg";

interface SliderDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Teks kecil di bawah judul. */
  description?: ReactNode;
  children: ReactNode;
  /** Area tetap di bawah panel (mis. tombol Batal/Simpan). Tidak ikut scroll. */
  footer?: ReactNode;
  /** Sisi tempat panel muncul. Default: "right" */
  side?: Side;
  /**
   * Lebar maksimal panel di layar sm (640px) ke atas: sm 320px, md 400px, lg 520px.
   * Di mobile (< 640px) panel selalu selebar layar. Default: "md"
   */
  size?: Size;
  /** Tutup saat overlay diklik. Default: true */
  closeOnOverlay?: boolean;
  /** Tampilkan tombol X di header. Default: true */
  showClose?: boolean;
  /** Class tambahan untuk panel. */
  className?: string;
  /** Class tambahan untuk area isi (body). */
  bodyClassName?: string;
}

// Harus sama dengan durasi di class `duration-[320ms]` di bawah.
const ANIM_MS = 320;

// Mobile: tanpa batas lebar (panel w-full = selebar layar).
// sm ke atas: dibatasi sesuai ukuran. Kelas ditulis utuh supaya terdeteksi Tailwind.
const SIZE: Record<Size, string> = {
  sm: "max-w-none sm:max-w-[320px]",
  md: "max-w-none sm:max-w-[400px]",
  lg: "max-w-none sm:max-w-[520px]",
};

/**
 * Panel geser dari samping (kanan/kiri). Cocok untuk form, detail, atau filter
 * yang butuh ruang lebih dari Modal tapi tidak menutup seluruh halaman.
 * API mirip <Drawer> dan <Modal>: open, onClose, title, children.
 *
 * Di mobile panel memenuhi seluruh lebar layar.
 */
export function SliderDrawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = "right",
  size = "md",
  closeOnOverlay = true,
  showClose = true,
  className = "",
  bodyClassName = "",
}: SliderDrawerProps) {
  const titleId = useId();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);

  // mount/unmount dengan animasi
  useEffect(() => {
    if (open) {
      lastFocused.current = document.activeElement as HTMLElement | null;
      setMounted(true);

      // Double rAF: pastikan browser sudah benar-benar menggambar posisi awal
      // (di luar layar) sebelum transisi dimulai. Dengan satu rAF, kadang
      // animasi masuk "loncat" karena state awal belum sempat dirender.
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
          if (!panelRef.current?.contains(document.activeElement)) {
            panelRef.current?.focus({ preventScroll: true });
          }
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setVisible(false);
    const t = setTimeout(() => {
      setMounted(false);
      lastFocused.current?.focus?.({ preventScroll: true });
    }, ANIM_MS);
    return () => clearTimeout(t);
  }, [open]);

  // Esc untuk menutup
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Kunci scroll body tanpa bikin halaman "bergeser" saat scrollbar hilang
  useEffect(() => {
    if (!mounted) return;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
    };
  }, [mounted]);

  if (!mounted) return null;

  const isRight = side === "right";
  const hiddenTransform = isRight ? "translate3d(100%,0,0)" : "translate3d(-100%,0,0)";

  return createPortal(
    <div
      // Saat sedang menutup, jangan terima klik supaya tidak ada double-trigger
      className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
    >
      {/* Overlay */}
      <div
        onClick={closeOnOverlay ? onClose : undefined}
        className={`absolute inset-0 bg-black/45 transition-opacity duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Panel: w-full = selebar layar di mobile, dibatasi SIZE mulai breakpoint sm */}
      <div
        ref={panelRef}
        tabIndex={-1}
        style={{ transform: visible ? "translate3d(0,0,0)" : hiddenTransform }}
        className={`absolute inset-y-0 flex w-full flex-col bg-app-surface shadow-xl outline-none will-change-transform transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          SIZE[size]
        } ${isRight ? "right-0" : "left-0"} ${className}`}
      >
        {(title || showClose) && (
          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-lg font-semibold text-app-text">
                  {title}
                </h2>
              )}
              {description && <p className="mt-0.5 text-sm text-app-muted">{description}</p>}
            </div>
            {showClose && (
              <button
                type="button"
                aria-label="Tutup"
                onClick={onClose}
                className="-mr-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-app-muted outline-none transition-colors hover:bg-app-border/30 hover:text-app-text focus-visible:ring-2 focus-visible:ring-app-primary"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}

        {/* Body: area yang bisa di-scroll */}
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2 ${bodyClassName}`}>
          {children}
        </div>

        {footer && (
          <div className="border-t border-app-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}