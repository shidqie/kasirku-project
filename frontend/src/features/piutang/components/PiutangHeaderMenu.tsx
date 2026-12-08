import { useEffect, useRef, useState } from "react";

type MenuItem = {
  label: string;
  onClick: () => void;
};

type PiutangHeaderMenuProps = {
  items?: MenuItem[];
};

export function PiutangHeaderMenu({ items = [] }: PiutangHeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Menu lainnya"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-black/5"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 min-w-44 rounded-lg border bg-white py-1 shadow-lg"
        >
          {items.length === 0 ? (
            <p className="px-3 py-2 text-sm text-gray-500">Belum ada aksi</p>
          ) : (
            items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-black/5"
              >
                {item.label}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}