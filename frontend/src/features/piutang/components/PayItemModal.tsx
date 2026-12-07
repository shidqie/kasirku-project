import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Modal } from "@/components/ui/Modal";
import { Stat } from "@/components/ui/Stat";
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
    <Modal
      open={open}
      onClose={onClose}
      title={`Bayar Item — ${bon.kodeBon}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Batal
          </Button>
          <Button
            loading={loading}
            disabled={selected.length === 0}
            onClick={() => onConfirm(selected)}
          >
            Bayar Item
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {unpaidItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-app-border p-3"
            >
              <Checkbox
                id={`pay-${item.id}`}
                checked={selected.includes(item.id)}
                onChange={() => toggle(item.id)}
                label={`${item.namaItem} × ${item.qty}`}
              />
              <span className="text-sm font-medium text-app-text">
                {formatRupiah(item.subtotal - item.terbayar)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-app-border pt-3">
          <Stat label="Total Dipilih" value={formatRupiah(totalSelected)} />
        </div>
      </div>
    </Modal>
  );
}
