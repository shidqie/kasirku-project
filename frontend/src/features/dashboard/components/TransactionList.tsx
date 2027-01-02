import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/Skeleton";
import { useRiwayatTransaksi } from "../hooks/useDashboard";
import { TransactionRow } from "./TransactionRow";

export function TransactionList() {
  const { data, loading } = useRiwayatTransaksi();

  return (
    <section className="flex h-full min-h-0 flex-col border-t border-app-border pt-5">
      <div className="flex shrink-0 items-baseline justify-between gap-3 pb-3">
        <h2 className="text-lg font-bold tracking-tight text-app-text">
          Riwayat Transaksi
        </h2>
        <Link
          to="/riwayat"
          className="shrink-0 text-sm font-medium text-app-text underline-offset-4 hover:underline"
        >
          Lihat semua
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : !data || data.length === 0 ? (
          <p className="text-sm text-app-muted">Belum ada transaksi.</p>
        ) : (
          <ul>
            {data.map((t) => (
              <TransactionRow key={t.id} trx={t} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
