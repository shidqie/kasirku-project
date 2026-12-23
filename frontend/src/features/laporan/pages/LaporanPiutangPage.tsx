import { useEffect, useState } from "react";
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
  type LaporanOpsi,
  type LaporanPiutangData,
  type LaporanPiutangRow,
  type LaporanQueryParams,
} from "@/features/laporan/api";
import { LaporanFilterBar } from "@/features/laporan/components/LaporanFilterBar";
import {
  LABEL_METODE,
  LABEL_STATUS_PIUTANG,
  TONE_STATUS_PIUTANG,
} from "@/features/laporan/labels";
import {
  formatAngka,
  formatRupiah,
  formatTanggalSingkat,
  formatTanggalWaktu,
} from "@/lib/format";
import { useToast } from "@/hooks/useToast";

export function LaporanPiutangPage() {
  const toast = useToast();
  const [query, setQuery] = useState<LaporanQueryParams>({
    ...DEFAULT_LAPORAN_QUERY,
  });
  const [opsi, setOpsi] = useState<LaporanOpsi | null>(null);
  const [data, setData] = useState<LaporanPiutangData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
    setExpandedId(null);

    laporanApi
      .piutang(query)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Laporan piutang gagal dimuat."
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
      await laporanApi.download("piutang", format, query);
      toast.success(
        `Laporan piutang ${format === "csv" ? "CSV" : "PDF"} diunduh.`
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

  const piutangColumns: DataTableColumn<LaporanPiutangRow>[] = [
    {
      id: "pelanggan",
      header: "Pelanggan",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-app-text">{row.namaPelanggan}</p>
          <p className="mt-0.5 text-xs text-app-muted">
            {row.teleponPelanggan || row.kodeBon}
          </p>
        </div>
      ),
    },
    {
      id: "nomor",
      header: "No. Kasbon / Transaksi",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-app-text">{row.kodeBon}</p>
          <p className="mt-0.5 text-xs text-app-muted">
            {row.nomorTransaksi}
          </p>
        </div>
      ),
      hideBelow: "lg",
      mobileLabel: "No. Kasbon:",
    },
    {
      id: "tanggal",
      header: "Tanggal",
      cell: (row) => formatTanggalSingkat(row.tanggalTransaksi),
      nowrap: true,
      hideBelow: "md",
      mobileLabel: "Tanggal:",
    },
    currencyColumn("totalTagihan", "Total Tagihan", (row) => row.totalTagihan),
    currencyColumn("terbayar", "Dibayar", (row) => row.terbayar, {
      hideBelow: "lg",
    }),
    currencyColumn("sisa", "Sisa", (row) => row.sisa),
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <Badge tone={TONE_STATUS_PIUTANG[row.status] ?? "neutral"}>
          {LABEL_STATUS_PIUTANG[row.status] ?? row.status}
        </Badge>
      ),
      mobileLabel: "Status:",
    },
  ];

  return (
    <div className="min-w-0 space-y-5 pb-6 text-app-text">
      <PageHeader
        title="Laporan Piutang"
        description="Tagihan kasbon pelanggan, pembayaran diterima, dan sisa piutang."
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
        showStatusPiutang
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
        <Alert tone="danger" title="Laporan piutang gagal dimuat">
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
                label="Total Sisa Piutang"
                value={formatRupiah(ringkasan.totalSisa)}
              />
              <Stat
                label="Total Tagihan"
                value={formatRupiah(ringkasan.totalTagihan)}
              />
            </StatGroup>

            <StatGroup cols={4}>
              <Stat
                label="Sudah Dibayar"
                value={formatRupiah(ringkasan.totalTerbayar)}
                compact
              />
              <Stat
                label="Jumlah Kasbon"
                value={formatAngka(ringkasan.jumlahBon)}
                suffix="kasbon"
                compact
              />
              <Stat
                label="Belum Lunas"
                value={formatAngka(ringkasan.belumLunas)}
                compact
              />
              <Stat
                label="Dibayar Sebagian"
                value={formatAngka(ringkasan.sebagian)}
                compact
              />
            </StatGroup>

            <StatGroup cols={2}>
              <Stat
                label="Lunas"
                value={formatAngka(ringkasan.lunas)}
                compact
              />
              <Stat
                label="Pelanggan Belum Lunas"
                value={formatAngka(ringkasan.jumlahPelangganBelumLunas)}
                suffix="pelanggan"
                compact
              />
            </StatGroup>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Rincian Piutang</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={piutangColumns}
                data={data.piutang}
                getRowId={(row) => row.id}
                loading={loading}
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Cari pelanggan, kode kasbon, nomor transaksi…"
                emptyTitle="Belum ada piutang"
                emptyDescription="Kasbon yang sesuai filter akan muncul di sini."
                noun="kasbon"
                desktopPageSize={10}
                expandedRowId={expandedId}
                onRowClick={(row) =>
                  setExpandedId((current) =>
                    current === row.id ? null : row.id
                  )
                }
                renderExpanded={(row) => (
                  <div className="space-y-4 py-4">
                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-app-muted">
                      <span>
                        Kasir:{" "}
                        <strong className="text-app-text">
                          {row.kasir ?? "-"}
                        </strong>
                      </span>
                      <span>
                        Metode:{" "}
                        <strong className="text-app-text">
                          {row.metodeTransaksi
                            ? LABEL_METODE[row.metodeTransaksi] ??
                              row.metodeTransaksi
                            : "-"}
                        </strong>
                      </span>
                      <span>
                        Tanggal kasbon:{" "}
                        <strong className="text-app-text">
                          {formatTanggalSingkat(row.tanggalBon)}
                        </strong>
                      </span>
                      {row.jatuhTempo && (
                        <span>
                          Jatuh tempo:{" "}
                          <strong className="text-app-text">
                            {formatTanggalSingkat(row.jatuhTempo)}
                          </strong>
                        </span>
                      )}
                      {row.diambilOleh && (
                        <span>
                          Diambil oleh:{" "}
                          <strong className="text-app-text">
                            {row.diambilOleh}
                          </strong>
                        </span>
                      )}
                    </div>

                    {row.catatan && (
                      <p className="text-xs text-app-muted">
                        Catatan: {row.catatan}
                      </p>
                    )}

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-app-text">
                        Item Tagihan
                      </h3>
                      <div className="divide-y divide-app-border border-y border-app-border">
                        {row.items.length === 0 ? (
                          <p className="py-3 text-sm text-app-muted">
                            Tidak ada rincian item.
                          </p>
                        ) : (
                          row.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-app-text">
                                  {item.namaItem}
                                </p>
                                <p className="mt-0.5 text-xs text-app-muted">
                                  {item.qty} × {formatRupiah(item.harga)} ·
                                  Terbayar {formatRupiah(item.terbayar)}
                                  {item.lunas ? " · Lunas" : ""}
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

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-app-text">
                        Riwayat Pembayaran
                      </h3>
                      <div className="divide-y divide-app-border border-y border-app-border">
                        {row.riwayatPembayaran.length === 0 ? (
                          <p className="py-3 text-sm text-app-muted">
                            Belum ada pembayaran diterima.
                          </p>
                        ) : (
                          row.riwayatPembayaran.map((pay) => (
                            <div
                              key={pay.id}
                              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-app-text">
                                  {formatRupiah(pay.jumlah)} ·{" "}
                                  {LABEL_METODE[pay.metode] ?? pay.metode}
                                </p>
                                <p className="mt-0.5 text-xs text-app-muted">
                                  {formatTanggalWaktu(pay.tanggal)} ·{" "}
                                  {pay.nomorPembayaran} · Diterima{" "}
                                  {pay.diterimaOleh}
                                </p>
                                {pay.catatan && (
                                  <p className="mt-0.5 text-xs text-app-muted">
                                    {pay.catatan}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
