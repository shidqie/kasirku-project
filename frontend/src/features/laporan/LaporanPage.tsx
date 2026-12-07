import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";

interface LaporanHarian {
  totalOmzet: number;
  count: number;
}

export function LaporanPage() {
  const [data, setData] = useState<LaporanHarian | null>(null);

  useEffect(() => {
    apiFetch<LaporanHarian>("/laporan/harian").then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-2 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
      <p className="font-mono-label text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        Ringkasan Penjualan
      </p>
      <p className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">
        {formatRupiah(data?.totalOmzet ?? 0)}
      </p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">
        Dari {data?.count ?? 0} transaksi terakhir
      </p>
    </div>
  );
}
