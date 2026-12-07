import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "@/lib/api-client";
import { formatRupiah } from "@/lib/format";
import { Skeleton } from "@/components/ui/Skeleton";

interface DashboardSummary {
  omzetHariIni: number;
  jumlahTransaksiHariIni: number;
  totalPiutangAktif: number;
  jumlahBonAktif: number;
  produkStokRendah: number;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DashboardSummary>("/dashboard/summary")
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <p className="font-mono-label text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Omzet Hari Ini
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {formatRupiah(data?.omzetHariIni ?? 0)}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {data?.jumlahTransaksiHariIni ?? 0} transaksi tercatat
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <p className="font-mono-label text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Piutang Aktif
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-amber-600 dark:text-amber-400">
            {formatRupiah(data?.totalPiutangAktif ?? 0)}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {data?.jumlahBonAktif ?? 0} nota belum lunas
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-neutral-900 dark:text-white">Akses Cepat</p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Stok menipis: {data?.produkStokRendah ?? 0} produk
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              to="/pos"
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              Buka Kasir
            </Link>
            <Link
              to="/piutang"
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-900 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              Cek Piutang
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
