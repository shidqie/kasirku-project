import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { Stat, StatGroup } from "@/components/ui/Stat";
import {
  DEFAULT_LAPORAN_QUERY,
  laporanApi,
  type LaporanKeuanganData,
  type LaporanOpsi,
  type LaporanQueryParams,
} from "@/features/laporan/api";
import { LaporanFilterBar } from "@/features/laporan/components/LaporanFilterBar";
import { LaporanTransaksiTable } from "@/features/laporan/components/LaporanTransaksiTable";
import { formatAngka, formatRupiah, formatTanggalSingkat } from "@/lib/format";
import { useToast } from "@/hooks/useToast";

function RincianRow({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <span className={bold ? "font-medium text-app-text" : "text-app-muted"}>
        {label}
      </span>
      <span
        className={
          bold
            ? "shrink-0 font-semibold tabular-nums text-app-text"
            : "shrink-0 font-medium tabular-nums text-app-text"
        }
      >
        {value}
      </span>
    </div>
  );
}

export function LaporanKeuanganPage() {
  const toast = useToast();
  const [query, setQuery] = useState<LaporanQueryParams>({
    ...DEFAULT_LAPORAN_QUERY,
  });
  const [opsi, setOpsi] = useState<LaporanOpsi | null>(null);
  const [data, setData] = useState<LaporanKeuanganData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);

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
      .keuangan(query)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Laporan keuangan gagal dimuat."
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
      await laporanApi.download("keuangan", format, query);
      toast.success(
        `Laporan keuangan ${format === "csv" ? "CSV" : "PDF"} diunduh.`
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
  const hppText =
    ringkasan?.hpp !== null && ringkasan?.hpp !== undefined
      ? formatRupiah(ringkasan.hpp)
      : "Belum tersedia";
  const labaKotorText =
    ringkasan?.labaKotor !== null && ringkasan?.labaKotor !== undefined
      ? formatRupiah(ringkasan.labaKotor)
      : "Belum tersedia";
  const labaBersihText =
    ringkasan?.labaBersih !== null && ringkasan?.labaBersih !== undefined
      ? formatRupiah(ringkasan.labaBersih)
      : "Belum tersedia";

  return (
    <div className="min-w-0 space-y-5 pb-6 text-app-text">
      <PageHeader
        title="Laporan Keuangan"
        description="Ringkasan penjualan, HPP, laba, dan penerimaan uang toko."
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
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-48" />
          <Skeleton className="h-56" />
        </div>
      )}

      {!loading && error && (
        <Alert tone="danger" title="Laporan keuangan gagal dimuat">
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
            <StatGroup cols={3}>
              <Stat
                label="Penjualan Bersih"
                value={formatRupiah(ringkasan.penjualanBersih)}
              />
              <Stat
                label={ringkasan.labaKotorTersedia ? "Laba Kotor" : "Laba Kotor"}
                value={
                  ringkasan.labaKotor !== null
                    ? formatRupiah(ringkasan.labaKotor)
                    : "—"
                }
              />
              <Stat
                label={ringkasan.labaBersihTersedia ? "Laba Bersih" : "Laba Bersih"}
                value={
                  ringkasan.labaBersih !== null
                    ? formatRupiah(ringkasan.labaBersih)
                    : "—"
                }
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
                label="Pengeluaran Tercatat"
                value={formatRupiah(ringkasan.pengeluaranTercatat)}
                compact
              />
            </StatGroup>

            <StatGroup cols={4}>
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
              <Stat
                label="Transaksi Berhasil"
                value={formatAngka(ringkasan.status.berhasil)}
                suffix="transaksi"
                compact
              />
            </StatGroup>
          </div>

          {!ringkasan.hppTersedia && (
            <p className="text-xs text-app-muted">
              HPP, laba kotor, dan laba bersih belum dapat dihitung karena
              sebagian item transaksi belum memiliki harga beli.
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Rincian Keuangan</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-app-border">
                  <RincianRow
                    label="Total Penjualan"
                    value={formatRupiah(ringkasan.totalPenjualan)}
                  />
                  <RincianRow
                    label="Diskon"
                    value={formatRupiah(ringkasan.diskon)}
                  />
                  <RincianRow
                    label="Retur"
                    value={formatRupiah(ringkasan.retur)}
                  />
                  <RincianRow
                    label="Penjualan Bersih"
                    value={formatRupiah(ringkasan.penjualanBersih)}
                    bold
                  />
                  <RincianRow label="HPP" value={hppText} />
                  <RincianRow label="Laba Kotor" value={labaKotorText} bold />
                  <RincianRow
                    label="Pengeluaran Tercatat"
                    value={formatRupiah(ringkasan.pengeluaranTercatat)}
                  />
                  <RincianRow label="Laba Bersih" value={labaBersihText} bold />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Penerimaan Uang</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-app-border">
                  <RincianRow
                    label="Penjualan Kredit (Kasbon)"
                    value={formatRupiah(ringkasan.penjualanKredit)}
                  />
                  <RincianRow
                    label="Penerimaan Penjualan"
                    value={formatRupiah(ringkasan.penerimaanPenjualan)}
                  />
                  <RincianRow
                    label="Penerimaan Piutang"
                    value={formatRupiah(ringkasan.penerimaanPiutang)}
                  />
                  <RincianRow
                    label="Total Penerimaan Uang"
                    value={formatRupiah(ringkasan.totalPenerimaanUang)}
                    bold
                  />
                </div>
                <p className="mt-3 text-xs text-app-muted">
                  Penjualan kasbon dipisahkan dari penerimaan uang tunai. Uang
                  kasbon dihitung saat pembayaran piutang diterima.
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Status Transaksi</CardTitle>
            </CardHeader>
            <CardContent>
              <StatGroup cols={4}>
                <Stat
                  label="Berhasil"
                  value={formatAngka(ringkasan.status.berhasil)}
                  compact
                />
                <Stat
                  label="Menunggu"
                  value={formatAngka(ringkasan.status.pending)}
                  compact
                />
                <Stat
                  label="Dibatalkan"
                  value={formatAngka(ringkasan.status.dibatalkan)}
                  compact
                />
                <Stat
                  label="Retur"
                  value={formatAngka(ringkasan.status.retur)}
                  compact
                />
              </StatGroup>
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
