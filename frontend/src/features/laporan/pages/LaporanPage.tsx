import { useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";
import { Stat, StatGroup } from "@/components/ui/Stat";
import {
  DataTable,
  currencyColumn,
  type DataTableColumn,
} from "@/components/table/DataTable";
import {
  DEFAULT_LAPORAN_QUERY,
  laporanApi,
  type LaporanMetodeRow,
  type LaporanOpsi,
  type LaporanPenjualanData,
  type LaporanProdukTerlaris,
  type LaporanQueryParams,
} from "@/features/laporan/api";
import { LaporanFilterBar } from "@/features/laporan/components/LaporanFilterBar";
import { LaporanSeriesChart } from "@/features/laporan/components/LaporanSeriesChart";
import { LaporanTransaksiTable } from "@/features/laporan/components/LaporanTransaksiTable";
import { LABEL_METODE, TONE_METODE } from "@/features/laporan/labels";
import { formatAngka, formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { useToast } from "@/hooks/useToast";

export function LaporanPage() {
  const toast = useToast();
  const [query, setQuery] = useState<LaporanQueryParams>({
    ...DEFAULT_LAPORAN_QUERY,
  });
  const [opsi, setOpsi] = useState<LaporanOpsi | null>(null);
  const [data, setData] = useState<LaporanPenjualanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [produkSearch, setProdukSearch] = useState("");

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
      .penjualan(query)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Laporan penjualan gagal dimuat."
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
      await laporanApi.download("penjualan", format, query);
      toast.success(
        `Laporan penjualan ${format === "csv" ? "CSV" : "PDF"} diunduh.`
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
  const metodeRows = useMemo(
    () =>
      (data?.pendapatan.berdasarkanMetode ?? []).filter(
        (row) =>
          row.jumlahTransaksi > 0 ||
          row.retur > 0 ||
          row.uangDiterima !== 0 ||
          row.penerimaanPiutang > 0
      ),
    [data]
  );

  const produkTerfilter = useMemo(() => {
    const keyword = produkSearch.trim().toLowerCase();
    const rows = data?.produkTerlaris ?? [];
    if (!keyword) return rows;
    return rows.filter((row) =>
      [row.namaProduk, row.kategori, row.namaSatuan]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    );
  }, [data, produkSearch]);

  const metodeColumns: DataTableColumn<LaporanMetodeRow>[] = [
    {
      id: "metode",
      header: "Metode",
      cell: (row) => (
        <Badge tone={TONE_METODE[row.metode] ?? "neutral"}>
          {LABEL_METODE[row.metode] ?? row.metode}
        </Badge>
      ),
    },
    {
      id: "jumlahTransaksi",
      header: "Transaksi",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.jumlahTransaksi),
      mobileLabel: "Transaksi:",
    },
    currencyColumn("penjualan", "Penjualan", (row) => row.penjualan, {
      hideBelow: "sm",
    }),
    currencyColumn("retur", "Retur", (row) => row.retur, {
      hideBelow: "md",
      className: "tabular-nums text-app-muted",
    }),
    currencyColumn("uangDiterima", "Uang Diterima", (row) => row.uangDiterima, {
      hideBelow: "lg",
    }),
    currencyColumn(
      "penerimaanPiutang",
      "Penerimaan Piutang",
      (row) => row.penerimaanPiutang,
      { hideBelow: "xl" }
    ),
    currencyColumn(
      "totalPenerimaanUang",
      "Total Penerimaan",
      (row) => row.totalPenerimaanUang
    ),
  ];

  const produkColumns: DataTableColumn<LaporanProdukTerlaris>[] = [
    {
      id: "produk",
      header: "Produk",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-app-text">{row.namaProduk}</p>
          <p className="mt-0.5 text-xs text-app-muted">
            {row.kategori || "-"}
          </p>
        </div>
      ),
    },
    {
      id: "jumlahTerjual",
      header: "Terjual",
      align: "right",
      nowrap: true,
      cell: (row) => `${formatAngka(row.jumlahTerjual)} ${row.namaSatuan}`,
      mobileLabel: "Terjual:",
    },
    {
      id: "stokKeluar",
      header: "Stok Keluar",
      align: "right",
      nowrap: true,
      cell: (row) => formatAngka(row.stokKeluar),
      hideBelow: "xl",
      mobileLabel: "Stok keluar:",
    },
    currencyColumn("totalPenjualan", "Total Penjualan", (row) => row.totalPenjualan),
    currencyColumn(
      "hpp",
      "HPP",
      (row) => row.hpp,
      {
        hideBelow: "lg",
        cell: (row) =>
          row.hppTersedia ? (
            formatRupiah(row.hpp)
          ) : (
            <span className="font-normal text-app-muted">Belum tersedia</span>
          ),
      }
    ),
    {
      id: "labaKotor",
      header: "Laba Kotor",
      align: "right",
      nowrap: true,
      cell: (row) =>
        row.labaKotor === null ? (
          <span className="text-app-muted">Belum tersedia</span>
        ) : (
          formatRupiah(row.labaKotor)
        ),
      className: "font-semibold tabular-nums",
      hideBelow: "md",
      mobileLabel: "Laba kotor:",
    },
  ];

  return (
    <div className="min-w-0 space-y-5 pb-6 text-app-text">
      <PageHeader
        title="Laporan Penjualan"
        description="Ringkasan penjualan, pendapatan, dan produk terlaris dari transaksi toko."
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
      />

      {data && (
        <p className="text-xs text-app-muted">
          Periode {formatTanggalSingkat(data.periode.dari)} s/d{" "}
          {formatTanggalSingkat(data.periode.sampai)}
        </p>
      )}

      {loading && !data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-40" />
          <Skeleton className="h-64" />
        </div>
      )}

      {!loading && error && (
        <Alert tone="danger" title="Laporan penjualan gagal dimuat">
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
                label="Penjualan Bersih"
                value={formatRupiah(ringkasan.penjualanBersih)}
              />
              <Stat
                label="Jumlah Transaksi"
                value={formatAngka(ringkasan.jumlahTransaksi)}
                suffix="transaksi"
              />
            </StatGroup>

            <StatGroup cols={4}>
              <Stat
                label="Total Penjualan"
                value={formatRupiah(ringkasan.totalPenjualan)}
                compact
              />
              <Stat
                label="Diskon"
                value={formatRupiah(ringkasan.diskon)}
                compact
              />
              <Stat
                label="Retur"
                value={formatRupiah(ringkasan.retur)}
                compact
              />
              <Stat
                label="Rata-rata Transaksi"
                value={formatRupiah(ringkasan.rataRataTransaksi)}
                compact
              />
            </StatGroup>

            <StatGroup cols={4}>
              <Stat
                label={ringkasan.hppTersedia ? "HPP" : "HPP (belum tersedia)"}
                value={
                  ringkasan.hpp !== null ? formatRupiah(ringkasan.hpp) : "—"
                }
                compact
              />
              <Stat
                label={
                  ringkasan.labaKotorTersedia
                    ? "Laba Kotor"
                    : "Laba Kotor (belum tersedia)"
                }
                value={
                  ringkasan.labaKotor !== null
                    ? formatRupiah(ringkasan.labaKotor)
                    : "—"
                }
                compact
              />
              <Stat
                label="Pengeluaran Tercatat"
                value={formatRupiah(ringkasan.pengeluaranTercatat)}
                compact
              />
              <Stat
                label={
                  ringkasan.labaBersihTersedia
                    ? "Laba Bersih"
                    : "Laba Bersih (belum tersedia)"
                }
                value={
                  ringkasan.labaBersih !== null
                    ? formatRupiah(ringkasan.labaBersih)
                    : "—"
                }
                compact
              />
            </StatGroup>

            <StatGroup cols={4}>
              <Stat
                label="Penjualan Kredit (Kasbon)"
                value={formatRupiah(ringkasan.penjualanKredit)}
                compact
              />
              <Stat
                label="Penerimaan Penjualan"
                value={formatRupiah(ringkasan.penerimaanPenjualan)}
                compact
              />
              <Stat
                label="Penerimaan Piutang"
                value={formatRupiah(ringkasan.penerimaanPiutang)}
                compact
              />
              <Stat
                label="Total Penerimaan Uang"
                value={formatRupiah(ringkasan.totalPenerimaanUang)}
                compact
              />
            </StatGroup>
          </div>

          {!ringkasan.hppTersedia && (
            <p className="text-xs text-app-muted">
              HPP dan laba belum dapat dihitung karena sebagian item transaksi
              belum memiliki harga beli.
            </p>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Pendapatan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <LaporanSeriesChart
                harian={data.pendapatan.harian}
                mingguan={data.pendapatan.mingguan}
                bulanan={data.pendapatan.bulanan}
                tahunan={data.pendapatan.tahunan}
              />

              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Per Metode Pembayaran</h3>
                <DataTable
                  columns={metodeColumns}
                  data={metodeRows}
                  getRowId={(row) => row.metode}
                  loading={loading}
                  paginated={false}
                  emptyTitle="Belum ada pendapatan"
                  emptyDescription="Penerimaan transaksi dan pembayaran piutang akan muncul di sini."
                  noun="metode"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Produk Terlaris</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={produkColumns}
                data={produkTerfilter}
                getRowId={(row) => `${row.produkId}-${row.namaSatuan}`}
                loading={loading}
                search={produkSearch}
                onSearchChange={setProdukSearch}
                searchPlaceholder="Cari produk, kategori, satuan…"
                emptyTitle="Belum ada produk terjual"
                emptyDescription="Penjualan produk pada periode ini akan muncul di sini."
                noun="produk"
                desktopPageSize={10}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rincian Transaksi</CardTitle>
            </CardHeader>
            <CardContent>
              <LaporanTransaksiTable data={data.transaksi} loading={loading} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
