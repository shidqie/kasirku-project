import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { formatRupiah } from "@/lib/format";
import { PiutangBon } from "../types";

interface PayItemModalProps {
  open: boolean;
  onClose: () => void;
  bon: PiutangBon | null;
  onConfirm: (itemIds: string[]) => void;
  loading?: boolean;
}

export function PayItemModal({
  open,
  onClose,
  bon,
  onConfirm,
  loading,
}: PayItemModalProps) {
  const [selected, setSelected] = useState<string[]>([]);

  if (!bon) return null;
  const unpaidItems = bon.items.filter((i) => !i.lunas);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const totalSelected = unpaidItems
    .filter((i) => selected.includes(i.id))
    .reduce((acc, i) => acc + (i.subtotal - i.terbayar), 0);

  return (
    <Modal open={open} onClose={onClose} title={`Bayar Item — ${bon.kodeBon}`}>
      <div className="space-y-4">
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {unpaidItems.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-center justify-between rounded-lg border border-neutral-200 p-3 text-sm text-neutral-900 dark:border-neutral-800 dark:text-neutral-100"
            >
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.includes(item.id)}
                  onChange={() => toggle(item.id)}
                  className="accent-neutral-900 dark:accent-white"
                />
                <span>
                  {item.namaItem} × {item.qty}
                </span>
              </div>
              <span className="font-medium">{formatRupiah(item.subtotal - item.terbayar)}</span>
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-neutral-200 pt-3 text-sm dark:border-neutral-800">
          <span className="text-neutral-500 dark:text-neutral-400">Total Dipilih</span>
          <span className="text-base font-semibold text-neutral-900 dark:text-white">
            {formatRupiah(totalSelected)}
          </span>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loading || selected.length === 0}
            onClick={() => onConfirm(selected)}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            {loading ? "Menyimpan..." : "Bayar Item"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
