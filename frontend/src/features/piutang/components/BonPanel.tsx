import { formatRupiah, formatTanggal } from "@/lib/format";
import { PiutangBon } from "../types";

interface BonPanelProps {
  bon: PiutangBon;
  onPayItem: (bon: PiutangBon) => void;
  onPayNota: (bon: PiutangBon) => void;
}

export function BonPanel({ bon, onPayItem, onPayNota }: BonPanelProps) {
  const statusBadge = {
    BELUM_LUNAS: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400",
    SEBAGIAN: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
    LUNAS: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
  }[bon.status];

  return (
    <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono-label text-xs font-semibold text-neutral-900 dark:text-white">
            {bon.kodeBon}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {formatTanggal(bon.createdAt)}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadge}`}>
          {bon.status.replace("_", " ")}
        </span>
      </div>

      <div className="divide-y divide-neutral-100 text-sm dark:divide-neutral-800">
        {bon.items.map((item) => (
          <div key={item.id} className="flex items-center justify-between py-1.5">
            <span
              className={
                item.lunas
                  ? "text-neutral-400 line-through dark:text-neutral-600"
                  : "text-neutral-900 dark:text-neutral-100"
              }
            >
              {item.namaItem} × {item.qty}
            </span>
            <span className="font-medium text-neutral-900 dark:text-white">
              {formatRupiah(item.subtotal)}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3 text-sm dark:border-neutral-800">
        <div>
          <span className="text-neutral-500 dark:text-neutral-400">Sisa: </span>
          <span className="font-semibold text-red-600 dark:text-red-400">
            {formatRupiah(bon.sisa)}
          </span>
        </div>
        {bon.status !== "LUNAS" && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onPayItem(bon)}
              className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              Bayar per Item
            </button>
            <button
              type="button"
              onClick={() => onPayNota(bon)}
              className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              Bayar Nota
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
