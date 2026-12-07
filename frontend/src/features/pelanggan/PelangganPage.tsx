import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { Pelanggan } from "@/types";
import { Empty } from "@/components/ui/Empty";

export function PelangganPage() {
  const [items, setItems] = useState<Pelanggan[]>([]);

  useEffect(() => {
    apiFetch<Pelanggan[]>("/pelanggan").then(setItems).catch(() => {});
  }, []);

  if (items.length === 0) {
    return <Empty title="Belum ada pelanggan" />;
  }

  return (
    <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
      {items.map((p) => (
        <div key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
          <div>
            <p className="font-medium text-neutral-900 dark:text-neutral-100">{p.nama}</p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{p.telepon ?? "-"}</p>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Limit {formatRupiah(p.limitPiutang)}
          </p>
        </div>
      ))}
    </div>
  );
}
