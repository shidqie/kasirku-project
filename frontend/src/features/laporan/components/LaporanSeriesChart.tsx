import { Empty } from "@/components/ui/Empty";
import { Tabs } from "@/components/ui/Tabs";
import type { LaporanSeriesRow } from "@/features/laporan/api";
import { formatAngka, formatRupiah } from "@/lib/format";

interface LaporanSeriesChartProps {
  harian: LaporanSeriesRow[];
  mingguan: LaporanSeriesRow[];
  bulanan: LaporanSeriesRow[];
  tahunan: LaporanSeriesRow[];
}

function SeriesBars({ rows }: { rows: LaporanSeriesRow[] }) {
  if (rows.length === 0) {
    return (
      <Empty
        title="Belum ada pendapatan pada periode ini"
        description="Grafik muncul setelah ada transaksi berhasil."
      />
    );
  }

  const maxValue = Math.max(
    1,
    ...rows.flatMap((row) => [
      Math.abs(row.penjualan),
      Math.abs(row.penerimaanUang),
    ])
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-app-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-full bg-app-primary" />
          Penjualan
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-full bg-app-muted/40" />
          Penerimaan uang
        </span>
      </div>

      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.kunci} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
              <span className="font-medium text-app-text">{row.kunci}</span>
              <span className="text-xs text-app-muted">
                {formatAngka(row.jumlahTransaksi)} transaksi
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-app-subtle">
                  <div
                    className="h-full rounded-full bg-app-primary"
                    style={{
                      width: `${Math.max(
                        2,
                        (Math.abs(row.penjualan) / maxValue) * 100
                      )}%`,
                    }}
                  />
                </div>
                <span className="w-28 shrink-0 text-right text-xs font-medium tabular-nums text-app-text sm:w-36">
                  {formatRupiah(row.penjualan)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-app-subtle">
                  <div
                    className="h-full rounded-full bg-app-muted/40"
                    style={{
                      width: `${Math.max(
                        2,
                        (Math.abs(row.penerimaanUang) / maxValue) * 100
                      )}%`,
                    }}
                  />
                </div>
                <span className="w-28 shrink-0 text-right text-xs tabular-nums text-app-muted sm:w-36">
                  {formatRupiah(row.penerimaanUang)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LaporanSeriesChart({
  harian,
  mingguan,
  bulanan,
  tahunan,
}: LaporanSeriesChartProps) {
  const items = [
    {
      id: "harian",
      label: "Harian",
      content: <SeriesBars rows={harian} />,
    },
    {
      id: "mingguan",
      label: "Mingguan",
      content: <SeriesBars rows={mingguan} />,
    },
    {
      id: "bulanan",
      label: "Bulanan",
      content: <SeriesBars rows={bulanan} />,
    },
    {
      id: "tahunan",
      label: "Tahunan",
      content: <SeriesBars rows={tahunan} />,
    },
  ];

  return <Tabs items={items} defaultValue="harian" />;
}
