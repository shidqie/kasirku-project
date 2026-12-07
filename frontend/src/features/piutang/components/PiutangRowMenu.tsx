import { MoreVertical } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";

interface PiutangRowMenuProps {
  onViewDetail: () => void;
  onPayAll: () => void;
}

export function PiutangRowMenu({ onViewDetail, onPayAll }: PiutangRowMenuProps) {
  return (
    <Menu
      trigger={
        <IconButton
          label="Menu piutang"
          icon={<MoreVertical className="h-4 w-4" />}
          variant="ghost"
          size="sm"
        />
      }
    >
      <button
        type="button"
        onClick={onViewDetail}
        className="block w-full px-4 py-2 text-left text-sm text-app-text hover:bg-app-subtle"
      >
        Lihat Daftar Bon
      </button>
      <button
        type="button"
        onClick={onPayAll}
        className="block w-full px-4 py-2 text-left text-sm text-success hover:bg-app-subtle"
      >
        Lunasi Semua
      </button>
    </Menu>
  );
}
