import { MoreVertical } from "lucide-react";
import { Menu } from "@/components/ui/Menu";

interface PiutangRowMenuProps {
  onViewDetail: () => void;
  onPayAll: () => void;
}

export function PiutangRowMenu({ onViewDetail, onPayAll }: PiutangRowMenuProps) {
  return (
    <Menu
      trigger={
        <button
          type="button"
          className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          aria-label="Menu piutang"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      }
    >
      <button
        type="button"
        onClick={onViewDetail}
        className="block w-full px-4 py-2 text-left text-sm text-neutral-900 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800"
      >
        Lihat Daftar Bon
      </button>
      <button
        type="button"
        onClick={onPayAll}
        className="block w-full px-4 py-2 text-left text-sm text-emerald-600 hover:bg-neutral-50 dark:text-emerald-400 dark:hover:bg-neutral-800"
      >
        Lunasi Semua
      </button>
    </Menu>
  );
}
