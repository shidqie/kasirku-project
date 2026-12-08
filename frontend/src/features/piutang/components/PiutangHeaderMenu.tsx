import type { ReactNode } from "react";
import { MoreVertical } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";

type MenuItem = {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
};

type PiutangHeaderMenuProps = {
  items?: MenuItem[];
};

export function PiutangHeaderMenu({ items = [] }: PiutangHeaderMenuProps) {
  return (
    <Menu
      trigger={
        <IconButton
          label="Menu lainnya"
          icon={<MoreVertical className="h-4 w-4" />}
          variant="ghost"
        />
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
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-app-text hover:bg-app-subtle"
          >
            {item.icon && (
              <span className="shrink-0 text-app-muted" aria-hidden>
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