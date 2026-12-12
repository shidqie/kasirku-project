import type { ReactNode } from "react";
import { MoreVertical } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";

export type HeaderMenuItem = {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Aksi berbahaya: teks merah dan dipisah garis di atasnya. */
  danger?: boolean;
};

type HeaderMenuProps = {
  items?: HeaderMenuItem[];
  label?: string;
};

/** Menu titik tiga di header halaman (Piutang, Riwayat Transaksi, dll.). */
export function HeaderMenu({ items = [], label = "Menu lainnya" }: HeaderMenuProps) {
  return (
    <Menu
      trigger={
        <IconButton label={label} icon={<MoreVertical className="h-4 w-4" />} variant="ghost" />
      }
    >
      {items.length === 0 ? (
        <p className="px-4 py-2 text-sm text-app-muted">Belum ada aksi</p>
      ) : (
        items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            disabled={item.disabled}
            className={`flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm hover:bg-app-subtle disabled:pointer-events-none disabled:opacity-50 ${
              item.danger ? "mt-1 border-t border-app-border text-danger" : "text-app-text"
            }`}
          >
            {item.icon && (
              <span
                className={`shrink-0 ${item.danger ? "text-danger" : "text-app-muted"}`}
                aria-hidden
              >
                {item.icon}
              </span>
            )}
            {item.label}
          </button>
        ))
      )}
    </Menu>
  );
}