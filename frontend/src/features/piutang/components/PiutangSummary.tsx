import { formatRupiah } from "@/lib/format";

interface PiutangSummaryProps {
  totalSisa: number;
  totalTerbayar: number;
  jumlahPelanggan: number;
}

export function PiutangSummary({
  totalSisa,
  totalTerbayar,
  jumlahPelanggan,
}: PiutangSummaryProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="font-mono-label text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Total Sisa Piutang
        </p>
        <p className="mt-1 text-xl font-semibold text-red-600 dark:text-red-400">
          {formatRupiah(totalSisa)}
        </p>
      </div>
      <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="font-mono-label text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Sudah Terbayar
        </p>
        <p className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
          {formatRupiah(totalTerbayar)}
        </p>
      </div>
      <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <p className="font-mono-label text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Pelanggan Berhutang
        </p>
        <p className="mt-1 text-xl font-semibold text-neutral-900 dark:text-white">
          {jumlahPelanggan} orang
        </p>
      </div>
    </div>
  );
}
