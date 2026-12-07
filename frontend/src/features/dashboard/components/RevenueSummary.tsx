import type { DashboardSummary } from "../types";

export const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");

type Props = Pick<DashboardSummary, "totalHariIni" | "tunai" | "qris" | "jumlahTransaksi">;

export function RevenueSummary({ totalHariIni, tunai, qris, jumlahTransaksi }: Props) {
  return (
    <div className="pb-1">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-slate-500 dark:text-slate-400">Pendapatan hari ini</p>
          <p className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums text-slate-900 dark:text-slate-50 sm:text-5xl">
            {rupiah(totalHariIni)}
          </p>
          <p className="mt-2 text-sm text-slate-400 dark:text-slate-500">
            {jumlahTransaksi} transaksi hari ini
          </p>
        </div>
        <dl className="shrink-0 space-y-2 text-left">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Tunai</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {rupiah(tunai)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">QRIS</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {rupiah(qris)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
