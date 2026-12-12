import { useCallback, useEffect, useState, useMemo } from "react";
import { Input } from "@/components/ui/Input";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { useLiveQuery } from "@neon/realtime-react";
import { apiFetch } from "@/lib/api-client";
import { realtimeClient } from "@/lib/realtime";
import { Produk } from "@/types";
import { Badge } from "@/components/ui/Badge";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import {
  normalisasiBarcode,
  ekstrakBarcodeDariTeks,
} from "@/lib/barcode";

interface ProdukRow {
  id: string;
  sku: string;
  nama: string;
  kategori?: string;
  satuan: string;
  hargaJual: number;
  stok: number;
}

interface LiveProdukRow extends ProdukRow {
  kategori: string;
}

const columns: DataTableColumn<ProdukRow>[] = [
  {
    id: "nama",
    header: "Nama produk",
    width: "30%",
    className: "font-semibold",
    cell: (p) => <div className="min-w-0 break-words">{p.nama}</div>,
  },
  {
    id: "sku",
    header: "SKU",
    width: "18%",
    hideBelow: "sm",
    nowrap: true,
    className: "font-mono-label text-xs text-app-muted",
    cell: (p) => p.sku,
  },
  {
    id: "kategori",
    header: "Kategori",
    width: "16%",
    hideBelow: "md",
    cell: (p) => p.kategori || <span className="text-app-muted/60">-</span>,
  },
  {
    id: "stok",
    header: "Stok",
    width: "15%",
    align: "right",
    nowrap: true,
    className: "tabular-nums",
    cell: (p) => `${p.stok} ${p.satuan}`,
    mobileCell: (p) => `Stok ${p.stok} ${p.satuan}`,
  },
  currencyColumn<ProdukRow>("hargaJual", "Harga jual", (p) => p.hargaJual, {
    width: "21%",
  }),
];

function ProdukTable({
  items,
  loading,
}: {
  items: readonly ProdukRow[];
  loading?: boolean;
}) {
  return (
    <DataTable
      columns={columns}
      data={items}
      getRowId={(p) => p.id}
      loading={loading}
      noun="produk"
      emptyTitle="Belum ada produk"
      emptyDescription="Tambahkan produk melalui seed atau API /produk."
    />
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

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-end">
        <Badge tone="success">Realtime ({status})</Badge>
      </div>
      <ProdukTable items={data ?? []} loading={!data} />
    </div>
  );
}

function ProdukSearch() {
  const [search, setSearch] = useState("");
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return [];
  }, [search]);

  return (
    <div className="mb-4">
      <Input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Cari produk berdasarkan nama, SKU, atau barcode..."
        aria-label="Cari produk"
      />
    </div>
  );
}

export function ProdukPage() {
  const [sealed, setSealed] = useState<SealedLiveQuery<LiveProdukRow> | null>(null);
  const [fallbackItems, setFallbackItems] = useState<Produk[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const filtered = useMemo(
    () => fallbackItems.filter(
      (p) =>
        p.nama.toLowerCase().includes(search.trim().toLowerCase()) ||
        (p.sku && p.sku.toLowerCase().includes(search.trim().toLowerCase())) ||
        (p.barcode && normalisasiBarcode(p.barcode).toLowerCase().includes(search.trim().toLowerCase()))
    ),
    [fallbackItems, search]
  );

  useEffect(() => {
    let active = true;

    const loadFallback = () =>
      apiFetch<Produk[]>("/produk")
        .then((items) => {
          if (active) setFallbackItems(items);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });

    if (realtimeClient) {
      apiFetch<SealedLiveQuery<LiveProdukRow>>("/realtime/produk/live", { method: "POST" })
        .then((result) => {
          if (active) setSealed(result);
        })
        .catch(() => loadFallback())
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      loadFallback();
    }

    return () => {
      active = false;
    };
  }, []);

  if (realtimeClient && sealed) {
    return <LiveProdukList initialSealed={sealed} />;
  }

  return (
    <div className="space-y-4">
      <ProdukSearch />
      <ProdukTable items={filtered} loading={loading} />
    </div>
  );
}