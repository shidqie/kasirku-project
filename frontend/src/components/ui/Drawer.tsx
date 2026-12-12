import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** Tutup saat overlay diklik. Default: true */
  closeOnOverlay?: boolean;
  /** Geser handle ke bawah untuk menutup. Default: true */
  swipeToClose?: boolean;
  /** Class tambahan untuk panel sheet. */
  className?: string;
  /** Class latar panel. Default: bg-app-surface. */
  panelClassName?: string;
}

const ANIM_MS = 300;
const CLOSE_THRESHOLD = 100; // px

/**
 * Bottom sheet. API sama dengan <Modal>: open, onClose, title, children,
 * jadi bisa langsung menggantikan Modal.
 *
 * Dirender lewat portal ke document.body supaya tidak terjebak di stacking
 * context induk, dan z-index-nya (60) berada di atas bottom nav (50) dan
 * overlay speed dial (40).
 */
export function Drawer({
  open,
  onClose,
  title,
  children,
  closeOnOverlay = true,
  swipeToClose = true,
  className = "",
  panelClassName = "bg-app-surface",
}: DrawerProps) {
  const titleId = useId();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);

  // mount/unmount dengan animasi
  useEffect(() => {
    if (open) {
      setDragY(0);
      setMounted(true);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = setTimeout(() => setMounted(false), ANIM_MS);
    return () => clearTimeout(t);
  }, [open]);

  // Esc untuk menutup
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // kunci scroll body
  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mounted]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeToClose) return;
    startY.current = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  };
  const onPointerUp = () => {
    if (startY.current === null) return;
    startY.current = null;
    setDragging(false);
    if (dragY > CLOSE_THRESHOLD) onClose();
    setDragY(0);
  };

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
    >
      {/* Overlay */}
      <div
        onClick={closeOnOverlay ? onClose : undefined}
        className={`absolute inset-0 bg-black/45 transition-opacity duration-300 motion-reduce:transition-none ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Sheet */}
      <div
        style={{ transform: visible ? `translateY(${dragY}px)` : "translateY(100%)" }}
        className={`absolute inset-x-0 bottom-0 mx-auto max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl ${panelClassName} shadow-[0_-4px_24px_rgba(0,0,0,0.12)] ${
          dragging ? "" : "transition-transform duration-300 ease-out motion-reduce:transition-none"
        } ${className}`}
      >
        {/* Handle */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`touch-none pb-2 pt-2.5 ${swipeToClose ? "cursor-grab" : ""}`}
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-app-border" />
        </div>

        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {title && (
            <h2 id={titleId} className="mt-2 text-lg font-semibold text-app-text">
              {title}
            </h2>
          )}
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}