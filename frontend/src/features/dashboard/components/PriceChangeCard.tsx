import { formatRupiah } from "@/lib/format";
import type { PriceChange } from "../types";

export function PriceChangeCard({ nama, hargaBaru, hargaLama }: PriceChange) {
  const naik = hargaBaru > hargaLama;
  const persen =
    hargaLama === 0 ? 0 : (Math.abs(hargaBaru - hargaLama) / hargaLama) * 100;
  const warna = naik
    ? "text-red-600 dark:text-red-400"
    : "text-green-600 dark:text-green-400";

  return (
    <article className="w-40 shrink-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <h3 className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
        {nama}
      </h3>
      <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
        {formatRupiah(hargaBaru)}
      </p>
      <p className="text-xs text-slate-400 line-through">
        {formatRupiah(hargaLama)}
      </p>
      <p className={`mt-1 text-sm font-medium ${warna}`}>
        {naik ? "▲" : "▼"}{" "}
        {persen.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
      </p>
    </article>
  );
}
