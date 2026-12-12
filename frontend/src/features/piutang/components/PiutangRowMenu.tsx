import { Eye, MoreVertical, Wallet } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";

interface PiutangRowMenuProps {
  onViewDetail: () => void;
  onPayAll: () => void;
  /** false kalau sisa piutang sudah 0, supaya "Lunasi Semua" tidak bisa dipilih. */
  canPayAll?: boolean;
}

const ITEM =
  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm outline-none transition-colors " +
  "hover:bg-app-subtle focus-visible:bg-app-subtle " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

export function PiutangRowMenu({
  onViewDetail,
  onPayAll,
  canPayAll = true,
}: PiutangRowMenuProps) {
  return (
    <>
      {/* Desktop / tablet: ikon langsung tampil, sama seperti Pelanggan */}
      <div className="hidden items-center justify-center gap-1 whitespace-nowrap sm:flex">
        <IconButton
          label="Lihat daftar bon"
          title="Lihat daftar bon"
          icon={<Eye className="h-4 w-4" />}
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={onViewDetail}
        />
        <IconButton
          label="Lunasi semua"
          title="Lunasi semua"
          icon={<Wallet className="h-4 w-4" />}
          variant="ghost"
          size="sm"
          className="shrink-0 text-success"
          disabled={!canPayAll}
          onClick={onPayAll}
        />
      </div>

      {/* HP: satu tombol titik tiga + dropdown */}
      <div className="flex justify-center sm:hidden">
        <Menu
          trigger={
            <IconButton
              label="Aksi"
              icon={<MoreVertical className="h-4 w-4" />}
              variant="ghost"
              size="sm"
            />
          }
        >
          <button
            type="button"
            role="menuitem"
            onClick={onViewDetail}
            className={`${ITEM} text-app-text`}
          >
            <Eye className="h-4 w-4" />
            Lihat Daftar Bon
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canPayAll}
            onClick={onPayAll}
            className={`${ITEM} text-success`}
          >
            <Wallet className="h-4 w-4" />
            Bayar
          </button>
        </Menu>
      </div>
    </>
  );
}