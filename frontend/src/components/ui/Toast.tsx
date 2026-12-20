import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { DURATION, useToastStore, type ToastItem } from "@/hooks/useToast";
import { cn } from "@/lib/cn";

/* Dua tampilan, dipilih menurut lebar layar (breakpoint sm = 640px):
   - Mobile  : kartu tipis di atas layar penuh, ikon status kecil dan garis
               sisa waktu, ditutup dengan menggeser ke kiri, kanan, atau atas.
   - Desktop : kartu di pojok kanan atas, ikon status, tombol tutup selalu
               tampil, garis tipis di dasar menunjukkan sisa waktu.
   Timer berhenti selama kartu disentuh (mobile) atau di-hover/difokus (desktop). */

type Tipe = ToastItem["type"];

const EXIT_MS = 180;

/** true kalau lebar layar sm (640px) ke atas. */
function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(min-width: 640px)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(min-width: 640px)").matches,
    () => false
  );
}

/* Ikon status + warna garis sisa waktu, dipakai kedua tampilan */
const IKON = {
  success: { icon: CheckCircle2, kelas: "text-success", garis: "bg-success/60" },
  info: { icon: Info, kelas: "text-app-muted", garis: "bg-app-muted/50" },
  error: { icon: AlertCircle, kelas: "text-danger", garis: "bg-danger/60" },
} as const;

/* ------------------------------ Mobile ------------------------------ */

const SWIPE_X = 70;
const SWIPE_UP = 36;

function ToastMobile({ toast, onClose }: { toast: ToastItem; onClose: () => void }) {
  const { icon: Icon, kelas, garis } = IKON[toast.type];
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  // Timer toast berhenti selama jari menahan/menggeser kartu
  const pause = useToastStore((s) => s.pause);
  const resume = useToastStore((s) => s.resume);
  const paused = dragging;
  useEffect(() => {
    if (paused) pause(toast.id);
    else resume(toast.id);
  }, [paused, pause, resume, toast.id]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const keluar = (x: number, y: number) => {
    if (leaving) return;
    setLeaving(Math.abs(x) >= Math.abs(y) ? { x: x < 0 ? -420 : 420, y: 0 } : { x: 0, y: -120 });
    window.setTimeout(onClose, EXIT_MS);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (leaving) return;
    start.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    // Vertikal hanya ke atas; ke bawah ditahan
    setDrag({ x: e.clientX - start.current.x, y: Math.min(0, e.clientY - start.current.y) });
  };

  const onUp = () => {
    if (!start.current) return;
    start.current = null;
    setDragging(false);
    if (Math.abs(drag.x) > SWIPE_X || drag.y < -SWIPE_UP) keluar(drag.x, drag.y);
    else setDrag({ x: 0, y: 0 });
  };

  const jarak = Math.hypot(drag.x, drag.y);
  const opacity = leaving ? 0 : shown ? 1 - Math.min(1, jarak / 220) * 0.6 : 0;
  const pos = leaving ?? (shown ? drag : { x: 0, y: -8 });

  return (
    <div
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        opacity,
        transition: dragging ? "none" : `transform ${EXIT_MS}ms ease-out, opacity ${EXIT_MS}ms ease-out`,
      }}
      className="pointer-events-auto relative flex w-full touch-none select-none items-center gap-3 overflow-hidden rounded-2xl border border-app-border bg-app-surface/90 px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.06)] backdrop-blur-md motion-reduce:transition-none"
    >
      <Icon className={cn("h-4 w-4 shrink-0", kelas)} aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words text-sm leading-snug text-app-text">{toast.message}</p>
      {/* Garis sisa waktu: menyusut dari penuh ke kosong selama durasi toast */}
      <span
        aria-hidden="true"
        style={{
          animation: `toast-sisa ${DURATION[toast.type]}ms linear forwards`,
          animationPlayState: paused ? "paused" : "running",
        }}
        className={cn("absolute bottom-0 left-0 h-0.5 w-full", garis)}
      />
    </div>
  );
}

/* ------------------------------ Desktop ----------------------------- */


function ToastDesktop({ toast, onClose }: { toast: ToastItem; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Timer toast berhenti selama kursor di atas kartu atau tombolnya difokus
  const pause = useToastStore((s) => s.pause);
  const resume = useToastStore((s) => s.resume);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) pause(toast.id);
    else resume(toast.id);
  }, [paused, pause, resume, toast.id]);
  const { icon: Icon, kelas, garis } = IKON[toast.type];

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const tutup = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onClose, EXIT_MS);
  };

  return (
    <div
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{
        transform: leaving ? "translateX(24px)" : shown ? "translateX(0)" : "translateX(16px)",
        opacity: leaving || !shown ? 0 : 1,
        transition: `transform ${EXIT_MS}ms ease-out, opacity ${EXIT_MS}ms ease-out`,
      }}
      className="pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-xl border border-app-border bg-app-surface px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.08)] motion-reduce:transition-none"
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", kelas)} aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words text-sm leading-snug text-app-text">{toast.message}</p>
      <button
        type="button"
        onClick={tutup}
        aria-label="Tutup notifikasi"
        className="-mr-1 -mt-0.5 shrink-0 rounded-md p-1 text-app-muted transition-colors hover:bg-app-subtle hover:text-app-text focus-visible:outline-2 focus-visible:outline-app-text"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {/* Garis sisa waktu: menyusut dari penuh ke kosong selama durasi toast */}
      <span
        aria-hidden="true"
        style={{
          animation: `toast-sisa ${DURATION[toast.type]}ms linear forwards`,
          animationPlayState: paused ? "paused" : "running",
        }}
        className={cn("absolute bottom-0 left-0 h-0.5 w-full", garis)}
      />
    </div>
  );
}

/* ----------------------------- Container ---------------------------- */

export function ToastContainer() {
  const { toasts, remove } = useToastStore();
  const desktop = useIsDesktop();
  const ref = useRef<HTMLDivElement>(null);

  // Top layer browser (Popover API): tampil DI ATAS modal/dialog/overlay apa pun.
  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void }) | null;
    if (!el) return;
    try {
      el.showPopover?.();
    } catch {
      /* sudah tampil / tidak didukung: abaikan */
    }
  }, []);

  return createPortal(
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed inset-auto z-[2147483647] m-0 flex flex-col gap-2 overflow-visible border-0 bg-transparent p-0",
        desktop
          ? // Desktop: pojok kanan atas, lebar tetap
            "right-4 top-[max(4rem,calc(env(safe-area-inset-top)+0.75rem))] w-[22rem] items-stretch"
          : // Mobile: merentang penuh di atas dengan jarak aman (termasuk notch)
            "left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] top-[max(3.75rem,calc(env(safe-area-inset-top)+0.75rem))] w-auto items-stretch"
      )}
    >
      <style>{"@keyframes toast-sisa{from{width:100%}to{width:0%}}"}</style>
      {toasts.map((t) =>
        desktop ? (
          <ToastDesktop key={t.id} toast={t} onClose={() => remove(t.id)} />
        ) : (
          <ToastMobile key={t.id} toast={t} onClose={() => remove(t.id)} />
        )
      )}
    </div>,
    document.body
  );
}