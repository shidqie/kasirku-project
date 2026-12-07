import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useUiScale } from "../useUiScale";

export interface QuickActionMenuItem {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** posisi relatif terhadap pusat FAB (px), pada skala 1 */
  x: number;
  y: number;
}

interface QuickActionFabProps {
  open: boolean;
  onClick: () => void;
  items: QuickActionMenuItem[];
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
}

const EASE_OUT_BACK = "cubic-bezier(0.34, 1.56, 0.64, 1)";
const EASE_IN = "cubic-bezier(0.4, 0, 1, 1)";
const ITEM_SIZE = 68; // diameter bulatan menu pada skala 1

export function QuickActionFab({ open, onClick, items }: QuickActionFabProps) {
  const reduced = usePrefersReducedMotion();
  const scale = useUiScale();
  const last = items.length - 1;

  const size = Math.round(ITEM_SIZE * scale);
  const fontSize = Math.max(10.5, Math.round(12 * scale * 10) / 10);
  const iconSize = Math.round(20 * Math.max(scale, 0.9));

  return (
    // Pusat FAB tepat di garis atas nav (-top-7 = setengah tinggi 56px)
    <div className="absolute -top-7 left-1/2 h-14 w-14 -translate-x-1/2">
      {/* Item menu melengkung */}
      {items.map((item, i) => {
        const delay = reduced ? 0 : open ? i * 45 : (last - i) * 25;

        const transition = reduced
          ? "none"
          : open
          ? `transform 380ms ${EASE_OUT_BACK} ${delay}ms, opacity 220ms ease-out ${delay}ms`
          : `transform 200ms ${EASE_IN} ${delay}ms, opacity 160ms ease-in ${delay}ms`;

        const x = Math.round(item.x * scale);
        const y = Math.round(item.y * scale);

        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onSelect}
            tabIndex={open ? 0 : -1}
            aria-hidden={!open}
            className={`absolute left-1/2 top-1/2 flex touch-manipulation flex-col items-center justify-center gap-1 rounded-full border border-neutral-200/80 bg-white text-neutral-900 shadow-lg outline-none will-change-transform [-webkit-tap-highlight-color:transparent] focus:outline-none active:brightness-95 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-50 ${
              open ? "" : "pointer-events-none"
            }`}
            style={{
              width: size,
              height: size,
              marginLeft: -size / 2,
              marginTop: -size / 2,
              opacity: open ? 1 : 0,
              transform: open
                ? `translate3d(${x}px, ${y}px, 0) scale(1)`
                : "translate3d(0, 0, 0) scale(0.3)",
              transition,
            }}
          >
            <span
              className="flex items-center justify-center [&>svg]:h-full [&>svg]:w-full"
              style={{ width: iconSize, height: iconSize }}
            >
              {item.icon}
            </span>
            <span
              className="whitespace-pre-line text-center font-medium leading-[1.1]"
              style={{ fontSize }}
            >
              {item.label}
            </span>
          </button>
        );
      })}

      {/* Cincin putih saat terbuka: jari-jari 37px, menutup lekukan nav (36px) */}
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-[9px] rounded-full bg-white will-change-transform dark:bg-neutral-900"
        style={{
          opacity: open ? 1 : 0,
          transform: open ? "scale(1)" : "scale(0.6)",
          transition: reduced
            ? "none"
            : `transform 350ms ${EASE_OUT_BACK}, opacity 200ms ease-out`,
        }}
      />

      {/* FAB utama (56px) dengan bayangan lembut */}
      <button
        type="button"
        onClick={onClick}
        aria-label={open ? "Tutup Quick Action" : "Quick Action"}
        aria-expanded={open}
        className="relative z-10 flex h-14 w-14 touch-manipulation items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-900 shadow-[0_4px_12px_rgba(15,23,42,0.12)] outline-none [-webkit-tap-highlight-color:transparent] focus:outline-none active:scale-95 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
      >
        {/* Ikon petir */}
        <svg
          viewBox="0 0 24 24"
          className="absolute h-7 w-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            opacity: open ? 0 : 1,
            transform: open ? "rotate(90deg) scale(0.5)" : "rotate(0) scale(1)",
            transition: reduced ? "none" : "transform 300ms ease, opacity 200ms ease",
          }}
        >
          <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
        </svg>

        {/* Ikon X */}
        <svg
          viewBox="0 0 24 24"
          className="absolute h-7 w-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          style={{
            opacity: open ? 1 : 0,
            transform: open ? "rotate(0) scale(1)" : "rotate(-90deg) scale(0.5)",
            transition: reduced ? "none" : "transform 300ms ease, opacity 200ms ease",
          }}
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}