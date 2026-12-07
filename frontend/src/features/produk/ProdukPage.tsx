import { useCallback, useEffect, useState } from "react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { useLiveQuery } from "@neon/realtime-react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { realtimeClient } from "@/lib/realtime";
import { Produk } from "@/types";
import { Empty } from "@/components/ui/Empty";

interface LiveProdukRow {
  id: string;
  sku: string;
  nama: string;
  kategori: string;
  satuan: string;
  hargaJual: number;
  stok: number;
}

function LiveProdukList({
  initialSealed,
}: {
  initialSealed: SealedLiveQuery<LiveProdukRow>;
}) {
  const refreshQuery = useCallback(
    () => apiFetch<SealedLiveQuery<LiveProdukRow>>("/realtime/produk/live", { method: "POST" }),
    []
  );
  const { data, status } = useLiveQuery(initialSealed, { refreshQuery });

  if (!data || data.length === 0) {
    return <Empty title="Belum ada produk" description="Tambahkan produk melalui seed atau API /produk." />;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Realtime ({status})
        </span>
      </div>
      <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
        {data.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <div>
              <p className="font-medium text-neutral-900 dark:text-neutral-100">{p.nama}</p>
              <p className="font-mono-label text-xs text-neutral-500 dark:text-neutral-400">
                {p.sku} · Stok {p.stok} {p.satuan}
              </p>
            </div>
            <p className="font-semibold text-neutral-900 dark:text-white">
              {formatRupiah(p.hargaJual)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProdukPage() {
  const [sealed, setSealed] = useState<SealedLiveQuery<LiveProdukRow> | null>(null);
  const [fallbackItems, setFallbackItems] = useState<Produk[]>([]);

  useEffect(() => {
    if (realtimeClient) {
      apiFetch<SealedLiveQuery<LiveProdukRow>>("/realtime/produk/live", { method: "POST" })
        .then(setSealed)
        .catch(() => {
          apiFetch<Produk[]>("/produk").then(setFallbackItems).catch(() => {});
        });
    } else {
      apiFetch<Produk[]>("/produk").then(setFallbackItems).catch(() => {});
    }
  }, []);

  if (realtimeClient && sealed) {
    return <LiveProdukList initialSealed={sealed} />;
  }

  if (fallbackItems.length === 0) {
    return <Empty title="Belum ada produk" description="Tambahkan produk melalui seed atau API /produk." />;
  }

  return (
    <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
      {fallbackItems.map((p) => (
        <div key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
          <div>
            <p className="font-medium text-neutral-900 dark:text-neutral-100">{p.nama}</p>
            <p className="font-mono-label text-xs text-neutral-500 dark:text-neutral-400">
              {p.sku} · Stok {p.stok} {p.satuan}
            </p>
          </div>
          <p className="font-semibold text-neutral-900 dark:text-white">
            {formatRupiah(p.hargaJual)}
          </p>
        </div>
      ))}
    </div>
  );
}
