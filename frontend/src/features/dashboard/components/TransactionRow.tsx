import type { TransactionItem } from "../types";
import { rupiah } from "./RevenueSummary";

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function formatWaktu(iso: string) {
  const d = new Date(iso);
  const jj = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}, ${jj}.${mm}`;
}

export function TransactionRow({ trx }: { trx: TransactionItem }) {
  return (
    <li className="flex items-start justify-between gap-3 border-b border-slate-200 py-3 last:border-b-0 dark:border-slate-800">
      <div className="min-w-0">
        <p className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">{trx.kode}</p>
        <p className="mt-1 text-xs text-slate-400">
          {formatWaktu(trx.createdAt)} · {trx.metodeBayar}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-base font-bold text-slate-900 dark:text-slate-50">{rupiah(trx.total)}</p>
      </div>
    </li>
  );
}
