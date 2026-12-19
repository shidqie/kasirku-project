import { useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Stat, StatGroup } from "@/components/ui/Stat";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import type { FilterConfig, FilterValues } from "@/components/table/DataTableToolbar";
import {
  DEFAULT_LAPORAN_QUERY,
  laporanApi,
  type LaporanOpsi,
  type LaporanPergerakanStokRow,
  type LaporanPersediaanData,
  type LaporanPersediaanRow,
  type LaporanQueryParams,
} from "@/features/laporan/api";
import { LaporanFilterBar } from "@/features/laporan/components/LaporanFilterBar";
import { LABEL_TIPE_PERGERAKAN } from "@/features/laporan/labels";
import {
  formatAngka,
  formatRupiah,
  formatTanggalSingkat,
  formatTanggalWaktu,
} from "@/lib/format";
import { useToast } from "@/hooks/useToast";

const STATUS_STOK: Record<string, { label: string; tone: BadgeTone }> = {
  tersedia: { label: "Tersedia", tone: "success" },
  menipis: { label: "Menipis", tone: "warning" },
  habis: { label: "Habis", tone: "danger" },
};

const TONE_TIPE: Record<string, BadgeTone> = {
  SALDO_AWAL: "default",
  MASUK: "success",
  KELUAR: "danger",
  RETUR: "info",
  PENYESUAIAN: "warning",
};

function statusStok(row: LaporanPersediaanRow): "tersedia" | "menipis" | "habis" {
  if (row.stokHabis) return "habis";
  if (row.stokMenipis) return "menipis";
  return "tersedia";
}

const FILTER_STOK: FilterConfig[] = [
  {
    key: "status",
    label: "Status stok",
    options: [
      { value: "tersedia", label: "Tersedia" },
      { value: "menipis", label: "Menipis" },
      { value: "habis", label: "Habis" },
    ],
  },
];

export function LaporanPersediaanPage() {
  const toast = useToast();
  const [query, setQuery] = useState<LaporanQueryParams>({
    ...DEFAULT_LAPORAN_QUERY,
  });
  const [opsi, setOpsi] = useState<LaporanOpsi | null>(null);
  const [data, setData] = useState<LaporanPersediaanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [produkSearch, setProdukSearch] = useState("");
  const [produkFilter, setProdukFilter] = useState<FilterValues>({});
  const [gerakSearch, setGerakSearch] = useState("");

  useEffect(() => {
    let active = true;
    laporanApi
      .opsi()
      .then((result) => {
        if (active) setOpsi(result);
      })
      .catch(() => {
        // Filter tetap bisa dipakai tanpa daftar opsi.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setData(null);

    laporanApi
      .persediaan(query)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Laporan persediaan gagal dimuat."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, refreshKey]);

  async function handleExport(format: "csv" | "pdf") {
    setExporting(format);
    try {
      await laporanApi.download("persediaan", format, query);
      toast.success(
        `Laporan persediaan ${format === "csv" ? "CSV" : "PDF"} diunduh.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengunduh laporan."
      );
    } finally {
      setExporting(null);
    }
  }

  const ringkasan = data?.ringkasan;

  const produkTerfilter = useMemo(() => {
    const keyword = produkSearch.trim().toLowerCase();
    const statusFilter = produkFilter.status;
    return (data?.produk ?? []).filter((row) => {
      if (statusFilter && statusStok(row) !== statusFilter) return false;
      if (!keyword) return true;
      return [row.kode, row.nama, row.kategori, row.satuan]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
  }, [data, produkSearch, produkFilter]);

  const gerakTerfilter = useMemo(() => {
    const keyword = gerakSearch.trim().toLowerCase();
    const rows = data?.pergerakan ?? [];
    if (!keyword) return rows;
    return rows.filter((row) =>
      [row.namaProduk, LABEL_TIPE_PERGERAKAN[row.tipe] ?? row.tipe, row.keterangan ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    );
  }, [data, gerakSearch]);

  const produkColumns: DataTableColumn<LaporanPersediaanRow>[] = [
    {
      id: "produk",
      header: "Produk",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-app-text">{row.nama}</p>
          <p className="mt-0.5 text-xs text-app-muted">{row.kode}</p>
        </div>
      ),
    },
    {
      id: "kategori",
      header: "Kategori",
      cell: (row) => row.kategori || "-",
      hideBelow: "lg",
      mobileLabel: "Kategori:",
    },
    {
      id: "stokAwal",
      header: "Stok Awal",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.stokAwal),
      hideBelow: "md",
      mobileLabel: "Stok awal:",
    },
    {
      id: "barangMasuk",
      header: "Masuk",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.barangMasuk),
      hideBelow: "lg",
      mobileLabel: "Masuk:",
    },
    {
      id: "barangKeluar",
      header: "Keluar",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.barangKeluar),
      hideBelow: "lg",
      mobileLabel: "Keluar:",
    },
    {
      id: "retur",
      header: "Retur",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.retur),
      hideBelow: "xl",
      mobileLabel: "Retur:",
    },
    {
      id: "penyesuaian",
      header: "Penyesuaian",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.penyesuaian),
      hideBelow: "xl",
      mobileLabel: "Penyesuaian:",
    },
    {
      id: "stokAkhir",
      header: "Stok Akhir",
      align: "right",
      nowrap: true,
      cell: (row) => (
        <span className="font-semibold tabular-nums">
          {formatAngka(row.stokAkhir)} {row.satuan}
        </span>
      ),
      mobileLabel: "Stok akhir:",
    },
    currencyColumn("hargaBeli", "Harga Beli", (row) => row.hargaBeli, {
      hideBelow: "lg",
    }),
    currencyColumn(
      "nilaiPersediaan",
      "Nilai Persediaan",
      (row) => row.nilaiPersediaan
    ),
    {
      id: "status",
      header: "Status",
      cell: (row) => {
        const meta = STATUS_STOK[statusStok(row)];
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
      mobileLabel: "Status:",
    },
  ];

  const gerakColumns: DataTableColumn<LaporanPergerakanStokRow>[] = [
    {
      id: "tanggal",
      header: "Tanggal",
      cell: (row) => formatTanggalWaktu(row.createdAt),
      nowrap: true,
      mobileLabel: "Tanggal:",
    },
    {
      id: "produk",
      header: "Produk",
      cell: (row) => row.namaProduk,
      mobileLabel: "Produk:",
    },
    {
      id: "tipe",
      header: "Tipe",
      cell: (row) => (
        <Badge tone={TONE_TIPE[row.tipe] ?? "neutral"}>
          {LABEL_TIPE_PERGERAKAN[row.tipe] ?? row.tipe}
        </Badge>
      ),
      mobileLabel: "Tipe:",
    },
    {
      id: "jumlah",
      header: "Jumlah",
      align: "right",
      nowrap: true,
      cell: (row) => (
        <span className="font-semibold tabular-nums">
          {row.jumlah > 0 ? "+" : ""}
          {formatAngka(row.jumlah)}
        </span>
      ),
      mobileLabel: "Jumlah:",
    },
    {
      id: "keterangan",
      header: "Keterangan",
      cell: (row) => row.keterangan || "-",
      hideBelow: "md",
      mobileLabel: "Keterangan:",
    },
  ];

  return (
    <div className="min-w-0 space-y-5 pb-6 text-app-text">
      <PageHeader
        title="Laporan Persediaan"
        description="Pergerakan dan nilai persediaan produk pada periode laporan."
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Muat ulang laporan"
              onClick={() => setRefreshKey((value) => value + 1)}
              disabled={loading}
              icon={<RefreshCw className={loading ? "animate-spin" : ""} />}
              iconOnly
            />
            <Button
              variant="outline"
              size="sm"
              loading={exporting === "csv"}
              disabled={loading || !data || exporting !== null}
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => handleExport("csv")}
            >
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={exporting === "pdf"}
              disabled={loading || !data || exporting !== null}
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => handleExport("pdf")}
            >
              PDF
            </Button>
          </>
        }
      />

      <LaporanFilterBar
        value={query}
        defaultValue={DEFAULT_LAPORAN_QUERY}
        opsi={opsi}
        onChange={setQuery}
        showSortProduk={false}
      />

      {data && (
        <p className="text-xs text-app-muted">
          Periode {formatTanggalSingkat(data.periode.dari)} s/d{" "}
          {formatTanggalSingkat(data.periode.sampai)}
        </p>
      )}

      {loading && !data && (
        <div className="space-y-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
          <Skeleton className="h-64" />
        </div>
      )}

      {!loading && error && (
        <Alert tone="danger" title="Laporan persediaan gagal dimuat">
          <p>{error}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            Coba lagi
          </Button>
        </Alert>
      )}

      {data && ringkasan && (
        <>
          <div className="space-y-3">
            <StatGroup cols={2}>
              <Stat
                label="Total Nilai Persediaan"
                value={formatRupiah(ringkasan.totalNilaiPersediaan)}
              />
              <Stat
                label="Total Produk"
                value={formatAngka(ringkasan.totalProduk)}
                suffix="produk"
              />
            </StatGroup>

            <StatGroup cols={4}>
              <Stat
                label="Total Stok Awal"
                value={formatAngka(ringkasan.totalStokAwal)}
                compact
              />
              <Stat
                label="Barang Masuk"
                value={formatAngka(ringkasan.totalBarangMasuk)}
                compact
              />
              <Stat
                label="Barang Keluar"
                value={formatAngka(ringkasan.totalBarangKeluar)}
                compact
              />
              <Stat
                label="Retur"
                value={formatAngka(ringkasan.totalRetur)}
                compact
              />
            </StatGroup>

            <StatGroup cols={4}>
              <Stat
                label="Penyesuaian"
                value={formatAngka(ringkasan.totalPenyesuaian)}
                compact
              />
              <Stat
                label="Total Stok Akhir"
                value={formatAngka(ringkasan.totalStokAkhir)}
                compact
              />
              <Stat
                label="Stok Menipis"
                value={formatAngka(ringkasan.jumlahStokMenipis)}
                compact
              />
              <Stat
                label="Stok Habis"
                value={formatAngka(ringkasan.jumlahStokHabis)}
                compact
              />
            </StatGroup>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Rincian Persediaan</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={produkColumns}
                data={produkTerfilter}
                getRowId={(row) => row.produkId}
                loading={loading}
                search={produkSearch}
                onSearchChange={setProdukSearch}
                searchPlaceholder="Cari kode, produk, kategori…"
                filters={FILTER_STOK}
                filterValues={produkFilter}
                onFilterChange={setProdukFilter}
                emptyTitle="Belum ada produk"
                emptyDescription="Produk aktif yang sesuai filter akan muncul di sini."
                noun="produk"
                desktopPageSize={10}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Riwayat Pergerakan Stok</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={gerakColumns}
                data={gerakTerfilter}
                getRowId={(row) => row.id}
                loading={loading}
                search={gerakSearch}
                onSearchChange={setGerakSearch}
                searchPlaceholder="Cari produk, tipe, keterangan…"
                emptyTitle="Belum ada pergerakan stok"
                emptyDescription="Pergerakan stok pada periode ini akan muncul di sini."
                noun="pergerakan"
                desktopPageSize={10}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
