import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { Empty } from "@/components/ui/Empty";

interface TransaksiRow {
  id: string;
  kode: string;
  metodeBayar: string;
  total: number;
  createdAt: string;
}

export function RiwayatPage() {
  const [items, setItems] = useState<TransaksiRow[]>([]);

  useEffect(() => {
    apiFetch<TransaksiRow[]>("/transaksi").then(setItems).catch(() => {});
  }, []);

  if (items.length === 0) {
    return <Empty title="Belum ada riwayat transaksi" />;
  }

  return (
    <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
      {items.map((t) => (
        <div key={t.id} className="flex items-center justify-between px-4 py-3 text-sm">
          <div>
            <p className="font-mono-label text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {t.kode}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {formatTanggal(t.createdAt)} · {t.metodeBayar}
            </p>
          </div>
          <p className="font-semibold text-neutral-900 dark:text-white">
            {formatRupiah(t.total)}
          </p>
        </div>
      ))}
    </div>
  );
}
