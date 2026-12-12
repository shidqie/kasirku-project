import { Stat } from "@/components/ui/Stat";
import { formatRupiah } from "@/lib/format";
import type { DashboardSummary } from "../types";

type Props = Partial<
  Pick<DashboardSummary, "totalHariIni" | "tunai" | "qris" | "jumlahTransaksi">
>;

export function RevenueSummary({
  totalHariIni = 0,
  tunai = 0,
  qris = 0,
  jumlahTransaksi = 0,
}: Props) {
  return (
    <div className="pb-1">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm leading-5 text-app-muted">Pendapatan hari ini</p>
          <p className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums text-app-text sm:text-5xl">
            {formatRupiah(totalHariIni)}
          </p>
          <p className="mt-2 text-sm text-app-muted">
            {jumlahTransaksi} transaksi hari ini
          </p>
        </div>

        <dl className="shrink-0 space-y-2 text-left">
          <Stat label="Tunai" value={formatRupiah(tunai)} />
          <Stat label="QRIS" value={formatRupiah(qris)} />
        </dl>
      </div>
    </div>
  );
}