import { useEffect } from "react";
import type { RefObject } from "react";

/**
 * Di mobile halaman tidak boleh ikut scroll: hanya baris tabel yang scroll
 * (DataTable scrollInside). Semua ancestor yang bisa scroll dikunci selama
 * halaman tampil, lalu dikembalikan saat pindah halaman atau layar melebar.
 */
const MOBILE_QUERY = "(max-width: 639.98px)";

export function usePageScrollLockOnMobile(pageRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    let unlock: (() => void) | null = null;

    const lock = () => {
      const start = pageRef.current;
      if (!start) return;

      const targets = new Set<HTMLElement>([document.documentElement, document.body]);
      for (let el = start.parentElement; el; el = el.parentElement) {
        const { overflowY } = getComputedStyle(el);
        if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
          targets.add(el);
        }
      }

      const saved = Array.from(targets).map((el) => ({
        el,
        overflow: el.style.overflow,
        overscroll: el.style.overscrollBehavior,
      }));
      for (const el of targets) {
        el.style.overflow = "hidden";
        el.style.overscrollBehavior = "none";
        el.scrollTop = 0;
      }

      unlock = () => {
        for (const { el, overflow, overscroll } of saved) {
          el.style.overflow = overflow;
          el.style.overscrollBehavior = overscroll;
        }
        unlock = null;
      };
    };

    const sync = () => {
      unlock?.();
      if (mql.matches) lock();
    };

    sync();
    mql.addEventListener("change", sync);
    return () => {
      mql.removeEventListener("change", sync);
      unlock?.();
    };
  }, [pageRef]);
}