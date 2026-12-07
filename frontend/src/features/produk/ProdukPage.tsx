import { useCallback, useEffect, useState } from "react";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { useLiveQuery } from "@neon/realtime-react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { realtimeClient } from "@/lib/realtime";
import { Produk } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Empty } from "@/components/ui/Empty";
import { ListRow } from "@/components/ui/ListRow";

interface LiveProdukRow {
  id: string;
  sku: string;
  nama: string;
  kategori: string;
  satuan: string;
  hargaJual: number;
  stok: number;
}

function ProductRows({
  items,
}: {
  items: ReadonlyArray<{ id: string; nama: string; sku: string; stok: number; satuan: string; hargaJual: number }>;
}) {
  return (
    <Card>
      <div className="px-4">
        {items.map((p) => (
          <ListRow
            key={p.id}
            className="items-center"
            title={p.nama}
            description={
              <span className="font-mono-label">
                {p.sku} · Stok {p.stok} {p.satuan}
              </span>
            }
            trailing={
              <p className="text-sm font-semibold text-app-text">
                {formatRupiah(p.hargaJual)}
              </p>
            }
          />
        ))}
      </div>
    </Card>
  );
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
        <Badge tone="success">Realtime ({status})</Badge>
      </div>
      <ProductRows items={data} />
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

  return <ProductRows items={fallbackItems} />;
}
