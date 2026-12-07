import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { NavIcon } from "@/components/ui/NavIcon";
import {
  BOTTOM_NAV_ITEMS,
  getMenuItem,
  QUICK_ACTION_ITEMS,
} from "@/app/menu.config";
import { BottomNavItem } from "./BottomNavItem";
import { QuickActionFab, QuickActionMenuItem } from "../quickaction/QuickActionFab";
import { useSafeBottom } from "../useSafeBottom";

/*
  Lekukan bulat (potongan lingkaran) dengan bahu membulat, seperti referensi.
  - Lingkaran jari-jari 36, berpusat di (100, 0.5) = tepat di garis atas nav.
  - FAB 56px (jari-jari 28) berpusat di titik yang sama, jadi celahnya rata 8px.
  - Bahu dibulatkan jari-jari 8 (tangen ke garis atas dan ke lingkaran).
  Titik tangen: kiri (56.73, .5) -> (64.6, 7.05); kanan (135.4, 7.05) -> (143.27, .5)
*/
const NOTCH_W = 200;
const NOTCH_H = 37;
const NOTCH_PATH =
  "M0 .5 H56.73 A8 8 0 0 1 64.6 7.05 A36 36 0 0 0 135.4 7.05 A8 8 0 0 1 143.27 .5 H200";

const QUICK_ACTION_POSITIONS = [
  { x: -118, y: -53 },
  { x: -49, y: -121 },
  { x: 49, y: -121 },
  { x: 118, y: -53 },
];

export function BottomNav() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const safeBottom = useSafeBottom();

  const bottomItems = BOTTOM_NAV_ITEMS.map((ref) => ({
    ref,
    item: getMenuItem(ref.path),
  }));
  const leftItems = bottomItems.slice(0, 2);
  const rightItems = bottomItems.slice(2, 4);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const toggle = () => setOpen((v) => !v);

  const go = (to: string) => () => {
    setOpen(false);
    navigate(to);
  };

  const menuItems: QuickActionMenuItem[] = QUICK_ACTION_ITEMS.map((ref, index) => {
    const item = getMenuItem(ref.path);
    const position = QUICK_ACTION_POSITIONS[index];

    return {
      id: item.id,
      label: ref.label,
      icon: <NavIcon name={item.icon} className="h-6 w-6" />,
      x: position.x,
      y: position.y,
      onSelect: go(item.path),
    };
  });

  return (
    <>
      <div
        onClick={() => setOpen(false)}
        aria-hidden
        className={`fixed inset-0 z-40 bg-slate-900/55 backdrop-blur-[2px] transition-opacity duration-300 ease-out motion-reduce:transition-none lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <nav className="fixed inset-x-0 bottom-0 z-50 lg:hidden">
        <div
          className="relative mx-auto max-w-3xl pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
          style={{ paddingBottom: safeBottom }}
        >
          {/* Background: garis atas + lekukan bulat */}
          <div className="pointer-events-none absolute inset-0 flex">
            <div className="flex-1 border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
            <div className="flex flex-none flex-col" style={{ width: NOTCH_W }}>
              <svg
                viewBox={`0 0 ${NOTCH_W} ${NOTCH_H}`}
                width={NOTCH_W}
                height={NOTCH_H}
                className="block"
                aria-hidden
              >
                <path
                  d={`${NOTCH_PATH} V${NOTCH_H} H0 Z`}
                  className="fill-white dark:fill-neutral-900"
                />
                <path
                  d={NOTCH_PATH}
                  fill="none"
                  className="stroke-neutral-200 dark:stroke-neutral-800"
                  strokeWidth="1"
                />
              </svg>
              <div className="flex-1 bg-white dark:bg-neutral-900" />
            </div>
            <div className="flex-1 border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
          </div>

          <div className="relative grid grid-cols-5 items-end px-1 min-[400px]:px-2">
            {leftItems.map(({ ref, item }) => (
              <BottomNavItem key={item.id} item={item} label={ref.label} />
            ))}

            {/* Kolom tengah: spacer ikon dan label sama dengan menu lain */}
            <div className="relative flex min-w-0 flex-col items-center justify-end gap-1 pt-3 pb-1.5">
              <QuickActionFab open={open} onClick={toggle} items={menuItems} />
              <div className="h-6 w-6" aria-hidden />
              <button
                type="button"
                onClick={toggle}
                tabIndex={-1}
                className={`relative z-20 whitespace-nowrap touch-manipulation text-[11px] font-medium outline-none transition-colors duration-200 [-webkit-tap-highlight-color:transparent] focus:outline-none min-[400px]:text-xs ${
                  open
                    ? "text-neutral-900 dark:text-white"
                    : "text-neutral-400 dark:text-neutral-500"
                }`}
              >
                Quick Action
              </button>
            </div>

            {rightItems.map(({ ref, item }) => (
              <BottomNavItem key={item.id} item={item} label={ref.label} />
            ))}
          </div>
        </div>
      </nav>
    </>
  );
}
