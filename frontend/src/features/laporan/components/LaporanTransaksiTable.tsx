import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import type { LaporanTransaksiRow } from "@/features/laporan/api";
import {
  LABEL_METODE,
  LABEL_STATUS_TRANSAKSI,
  TONE_METODE,
  TONE_STATUS_TRANSAKSI,
} from "@/features/laporan/labels";
import { formatRupiah, formatTanggalWaktu } from "@/lib/format";

interface LaporanTransaksiTableProps {
  data: readonly LaporanTransaksiRow[];
  loading?: boolean;
}

export function LaporanTransaksiTable({
  data,
  loading = false,
}: LaporanTransaksiTableProps) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return data;
    return data.filter((row) => {
      const text = [
        row.kode,
        row.kasir,
        row.pelanggan,
        row.metodeBayar,
        ...row.item.map((item) => item.namaProduk),
      ]
        .join(" ")
        .toLowerCase();
      return text.includes(keyword);
    });
  }, [data, search]);

  const columns: DataTableColumn<LaporanTransaksiRow>[] = [
    {
      id: "kode",
      header: "Transaksi",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-app-text">{row.kode}</p>
          <p className="mt-0.5 text-xs text-app-muted">
            {formatTanggalWaktu(row.tanggal)}
          </p>
        </div>
      ),
      nowrap: true,
    },
    {
      id: "kasir",
      header: "Kasir",
      cell: (row) => row.kasir,
      hideBelow: "md",
      mobileLabel: "Kasir:",
    },
    {
      id: "pelanggan",
      header: "Pelanggan",
      cell: (row) => row.pelanggan,
      hideBelow: "sm",
      mobileLabel: "Pelanggan:",
    },
    {
      id: "metode",
      header: "Metode",
      cell: (row) => (
        <Badge tone={TONE_METODE[row.metodeBayar] ?? "neutral"}>
          {LABEL_METODE[row.metodeBayar] ?? row.metodeBayar}
        </Badge>
      ),
      hideBelow: "lg",
      mobileLabel: "Metode:",
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <Badge tone={TONE_STATUS_TRANSAKSI[row.paymentStatus] ?? "neutral"}>
          {LABEL_STATUS_TRANSAKSI[row.paymentStatus] ?? row.paymentStatus}
        </Badge>
      ),
      hideBelow: "lg",
      mobileLabel: "Status:",
    },
    currencyColumn("subtotal", "Subtotal", (row) => row.subtotal, {
      hideBelow: "xl",
    }),
    currencyColumn("diskon", "Diskon", (row) => row.diskon, {
      hideBelow: "xl",
      className: "tabular-nums text-app-muted",
    }),
    currencyColumn("total", "Total", (row) => row.total),
  ];

  return (
    <DataTable
      columns={columns}
      data={filtered}
      getRowId={(row) => row.id}
      loading={loading}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari kode, kasir, pelanggan, produk…"
      emptyTitle="Belum ada transaksi"
      emptyDescription="Transaksi yang sesuai filter akan muncul di sini."
      noun="transaksi"
      desktopPageSize={10}
      expandedRowId={expandedId}
      onRowClick={(row) =>
        setExpandedId((current) => (current === row.id ? null : row.id))
      }
      renderExpanded={(row) => (
        <div className="space-y-3 py-4">
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-app-muted">
            <span>
              Kasir: <strong className="text-app-text">{row.kasir}</strong>
            </span>
            <span>
              Pelanggan:{" "}
              <strong className="text-app-text">{row.pelanggan}</strong>
            </span>
            <span>{formatTanggalWaktu(row.tanggal)}</span>
          </div>
          <div className="divide-y divide-app-border border-y border-app-border">
            {row.item.length === 0 ? (
              <p className="py-3 text-sm text-app-muted">
                Transaksi tanpa rincian item.
              </p>
            ) : (
              row.item.map((item, index) => (
                <div
                  key={`${row.id}-${index}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-app-text">
                      {item.namaProduk}
                    </p>
                    <p className="mt-0.5 text-xs text-app-muted">
                      {item.qty} {item.namaSatuan} × {formatRupiah(item.harga)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-app-text">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    />
  );
}
