import { Stat } from "@/components/ui/Stat";
import type { DashboardSummary } from "../types";

export const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");

type Props = Pick<DashboardSummary, "totalHariIni" | "tunai" | "qris" | "jumlahTransaksi">;

export function RevenueSummary({ totalHariIni, tunai, qris, jumlahTransaksi }: Props) {
  return (
    <div className="pb-1">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-app-muted">Pendapatan hari ini</p>
          <p className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums text-app-text sm:text-5xl">
            {rupiah(totalHariIni)}
          </p>
          <p className="mt-2 text-sm text-app-muted">
            {jumlahTransaksi} transaksi hari ini
          </p>
        </div>
        <dl className="shrink-0 space-y-2 text-left">
          <Stat label="Tunai" value={rupiah(tunai)} />
          <Stat label="QRIS" value={rupiah(qris)} />
        </dl>
      </div>
    </div>
  );
}
